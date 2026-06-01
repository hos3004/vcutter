use std::io::BufRead;
use std::process::{Command, Stdio};
use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use tauri::{ipc::Channel, AppHandle, Manager, State};

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct VideoInfo {
    pub path: String,
    pub duration: f64,
    pub width: u32,
    pub height: u32,
    pub fps: f64,
    pub codec: String,
    pub audio_codec: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Clip {
    pub id: String,
    pub name: String,
    pub in_point: f64,
    pub out_point: f64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct OverlaySettings {
    pub logo_enabled: bool,
    pub logo_path: String,
    pub logo_x: i32,
    pub logo_y: i32,
    pub text_enabled: bool,
    pub text: String,
    pub font_size: u32,
    pub font_color: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ProjectData {
    pub source_video: Option<VideoInfo>,
    pub clips: Vec<Clip>,
    pub overlay: OverlaySettings,
    pub intro_path: String,
    pub outro_path: String,
    pub output_path: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ExportProgress {
    pub clip_id: String,
    pub progress: f64,
    pub status: String,
    pub error: Option<String>,
    pub output_path: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct HwAccelInfo {
    pub available: String,
}

struct AppState {
    hw_accel: Mutex<String>,
}

fn detect_hw_accel() -> String {
    let nvenc = Command::new("ffmpeg")
        .args(["-hide_banner", "-encoders"])
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .output()
        .ok();
    if let Some(output) = nvenc {
        let stdout = String::from_utf8_lossy(&output.stdout);
        if stdout.contains("nvenc") {
            return "nvenc".to_string();
        }
        if stdout.contains("videotoolbox") {
            return "videotoolbox".to_string();
        }
    }
    "none".to_string()
}

#[derive(Serialize, Deserialize)]
struct FfprobeStream {
    codec_type: Option<String>,
    codec_name: Option<String>,
    width: Option<u32>,
    height: Option<u32>,
    r_frame_rate: Option<String>,
}

#[derive(Serialize, Deserialize)]
struct FfprobeFormat {
    duration: Option<String>,
}

#[derive(Serialize, Deserialize)]
struct FfprobeOutput {
    streams: Option<Vec<FfprobeStream>>,
    format: Option<FfprobeFormat>,
}

fn parse_fps(r_frame_rate: &str) -> f64 {
    if let Some(pos) = r_frame_rate.find('/') {
        let num: f64 = r_frame_rate[..pos].parse().unwrap_or(0.0);
        let den: f64 = r_frame_rate[pos + 1..].parse().unwrap_or(1.0);
        if den > 0.0 {
            return num / den;
        }
    }
    r_frame_rate.parse::<f64>().unwrap_or(0.0)
}

#[tauri::command]
async fn probe_video(path: String) -> Result<VideoInfo, String> {
    let output = Command::new("ffprobe")
        .args([
            "-v",
            "quiet",
            "-print_format",
            "json",
            "-show_format",
            "-show_streams",
            &path,
        ])
        .output()
        .map_err(|e| format!("Failed to run ffprobe: {}. Is ffprobe installed and in PATH?", e))?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err(format!("ffprobe failed: {}", stderr));
    }

    let stdout = String::from_utf8_lossy(&output.stdout);
    let parsed: FfprobeOutput =
        serde_json::from_str(&stdout).map_err(|e| format!("Failed to parse ffprobe output: {}", e))?;

    let streams = parsed.streams.unwrap_or_default();
    let video_stream = streams.iter().find(|s| s.codec_type.as_deref() == Some("video"));
    let audio_stream = streams.iter().find(|s| s.codec_type.as_deref() == Some("audio"));

    let video = video_stream.ok_or_else(|| "No video stream found".to_string())?;

    let duration = parsed
        .format
        .as_ref()
        .and_then(|f| f.duration.as_ref())
        .and_then(|d| d.parse::<f64>().ok())
        .unwrap_or(0.0);

    let fps = video
        .r_frame_rate
        .as_deref()
        .map(parse_fps)
        .unwrap_or(0.0);

    Ok(VideoInfo {
        path,
        duration,
        width: video.width.unwrap_or(0),
        height: video.height.unwrap_or(0),
        fps,
        codec: video.codec_name.clone().unwrap_or_else(|| "unknown".to_string()),
        audio_codec: audio_stream
            .and_then(|s| s.codec_name.clone())
            .unwrap_or_else(|| "none".to_string()),
    })
}

#[tauri::command]
async fn get_hw_accel(state: State<'_, AppState>) -> Result<HwAccelInfo, String> {
    let hw = state.hw_accel.lock().map_err(|e| e.to_string())?;
    Ok(HwAccelInfo {
        available: hw.clone(),
    })
}

#[tauri::command]
async fn export_clip(
    app: AppHandle,
    clip_id: String,
    source_path: String,
    start_time: f64,
    end_time: f64,
    output_path: String,
    logo_enabled: bool,
    logo_path: String,
    text_enabled: bool,
    text: String,
    font_size: u32,
    font_color: String,
    intro_path: String,
    outro_path: String,
    hw_accel: String,
    on_event: Channel<ExportProgress>,
) -> Result<(), String> {
    let tmp_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to get app data dir: {}", e))?;
    std::fs::create_dir_all(&tmp_dir).map_err(|e| format!("Failed to create temp dir: {}", e))?;

    let segment_path = tmp_dir.join(format!("segment_{}.mp4", clip_id));
    let filtered_path = tmp_dir.join(format!("filtered_{}.mp4", clip_id));
    let concat_path = tmp_dir.join(format!("concat_{}.mp4", clip_id));

    let duration = end_time - start_time;
    if duration <= 0.0 {
        return Err("End time must be greater than start time".to_string());
    }

    // Step 1: Extract segment
    send_progress(&on_event, &clip_id, 0.0, "exporting", None, None);
    let status = Command::new("ffmpeg")
        .args([
            "-y",
            "-ss",
            &format_start_time(start_time),
            "-i",
            &source_path,
            "-to",
            &format_duration(duration),
            "-c",
            "copy",
            "-avoid_negative_ts",
            "make_zero",
            segment_path.to_str().unwrap(),
        ])
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .map_err(|e| format!("Failed to run FFmpeg for segment extraction: {}", e))?;

    if !status.success() {
        return Err("Segment extraction failed".to_string());
    }
    send_progress(&on_event, &clip_id, 20.0, "exporting", None, None);

    let has_logo = logo_enabled && !logo_path.is_empty();
    let has_text = text_enabled && !text.is_empty();
    let has_intro = !intro_path.is_empty();
    let has_outro = !outro_path.is_empty();

    let current_input = if has_logo || has_text {
        // Step 2: Apply filters
        let mut args = vec![
            "-y".to_string(),
            "-i".to_string(),
            segment_path.to_str().unwrap().to_string(),
        ];

        if has_logo {
            args.push("-i".to_string());
            args.push(logo_path.clone());
        }

        let mut filter_parts: Vec<String> = Vec::new();
        if has_logo {
            filter_parts.push(format!(
                "[0:v][1:v]overlay={}:{}",
                logo_x_default(&logo_path),
                logo_y_default(&logo_path)
            ));
        }
        if has_text {
            let escaped_text = text.replace('\'', "'\\\\\\''");
            let text_filter = format!(
                "drawtext=text='{}':fontsize={}:fontcolor={}:x=10:y=10",
                escaped_text, font_size, font_color
            );
            if has_logo {
                // Chain after overlay
                filter_parts.push(text_filter);
            } else {
                filter_parts.push(format!("[0:v]{}", text_filter));
            }
        }

        let filter_complex = if has_logo && has_text {
            // overlay produces output on [0], then drawtext on that
            format!("{}[v0];[v0]{}", filter_parts[0], filter_parts[1])
        } else if has_logo {
            filter_parts[0].clone()
        } else {
            filter_parts[0].clone()
        };

        if !filter_complex.is_empty() {
            if has_logo && has_text {
                args.push("-filter_complex".to_string());
                args.push(filter_complex);
                args.push("-map".to_string());
                args.push("[v1]".to_string());
            } else if has_logo {
                args.push("-filter_complex".to_string());
                args.push(filter_complex);
                args.push("-map".to_string());
                args.push("[0]".to_string());
            } else {
                args.push("-vf".to_string());
                args.push(filter_complex);
            }
        }

        args.push("-c:v".to_string());
        args.push("libx264".to_string());
        args.push("-preset".to_string());
        args.push("medium".to_string());
        args.push("-crf".to_string());
        args.push("23".to_string());
        args.push("-c:a".to_string());
        args.push("aac".to_string());
        args.push("-b:a".to_string());
        args.push("192k".to_string());
        args.push(filtered_path.to_str().unwrap().to_string());

        let status = Command::new("ffmpeg")
            .args(&args)
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status()
            .map_err(|e| format!("Failed to run FFmpeg for filtering: {}", e))?;

        if !status.success() {
            return Err("Filtering step failed".to_string());
        }
        send_progress(&on_event, &clip_id, 45.0, "exporting", None, None);
        filtered_path.to_str().unwrap().to_string()
    } else {
        segment_path.to_str().unwrap().to_string()
    };

    // Step 3: Concat intro/outro
    let final_input = if has_intro || has_outro {
        let concat_file = tmp_dir.join(format!("concat_list_{}.txt", clip_id));
        let mut concat_content = String::new();
        if has_intro {
            concat_content.push_str(&format!("file '{}'\n", intro_path.replace('\'', "'\\''")));
        }
        concat_content.push_str(&format!("file '{}'\n", current_input.replace('\'', "'\\''")));
        if has_outro {
            concat_content.push_str(&format!("file '{}'\n", outro_path.replace('\'', "'\\''")));
        }
        std::fs::write(&concat_file, &concat_content)
            .map_err(|e| format!("Failed to write concat file: {}", e))?;

        let status = Command::new("ffmpeg")
            .args([
                "-y",
                "-f",
                "concat",
                "-safe",
                "0",
                "-i",
                concat_file.to_str().unwrap(),
                "-c",
                "copy",
                concat_path.to_str().unwrap(),
            ])
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status()
            .map_err(|e| format!("Failed to run FFmpeg for concat: {}", e))?;

        if !status.success() {
            return Err("Concat step failed".to_string());
        }
        send_progress(&on_event, &clip_id, 65.0, "exporting", None, None);
        concat_path.to_str().unwrap().to_string()
    } else {
        current_input
    };

    // Step 4: Final encode
    send_progress(&on_event, &clip_id, 70.0, "exporting", None, None);

    let encoder = match hw_accel.as_str() {
        "nvenc" => "h264_nvenc",
        "videotoolbox" => "h264_videotoolbox",
        _ => "libx264",
    };

    let mut encode_args = vec![
        "-y".to_string(),
        "-i".to_string(),
        final_input.clone(),
    ];

    match encoder {
        "h264_nvenc" => {
            encode_args.extend_from_slice(&[
                "-c:v".to_string(),
                "h264_nvenc".to_string(),
                "-preset".to_string(),
                "medium".to_string(),
                "-cq".to_string(),
                "23".to_string(),
            ]);
        }
        "h264_videotoolbox" => {
            encode_args.extend_from_slice(&[
                "-c:v".to_string(),
                "h264_videotoolbox".to_string(),
                "-allow_sw".to_string(),
                "1".to_string(),
                "-quality".to_string(),
                "70".to_string(),
            ]);
        }
        _ => {
            encode_args.extend_from_slice(&[
                "-c:v".to_string(),
                "libx264".to_string(),
                "-preset".to_string(),
                "medium".to_string(),
                "-crf".to_string(),
                "23".to_string(),
            ]);
        }
    }

    encode_args.extend_from_slice(&[
        "-c:a".to_string(),
        "aac".to_string(),
        "-b:a".to_string(),
        "192k".to_string(),
        output_path.clone(),
    ]);

    let mut child = Command::new("ffmpeg")
        .args(&encode_args)
        .stdout(Stdio::null())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("Failed to spawn FFmpeg: {}", e))?;

    let stderr = child.stderr.take().unwrap();
    let reader = std::io::BufReader::new(stderr);
    let duration_secs = end_time - start_time;

    for line in reader.lines() {
        if let Ok(line) = line {
            if let Some(time_str) = line.find("time=") {
                let time_part = &line[time_str + 5..];
                if let Some(space) = time_part.find(' ') {
                    let time_str = &time_part[..space];
                    if let Some(secs) = parse_ffmpeg_time(time_str) {
                        let progress = 70.0 + (secs / duration_secs * 30.0).min(30.0);
                        send_progress(
                            &on_event,
                            &clip_id,
                            progress,
                            "exporting",
                            None,
                            None,
                        );
                    }
                }
            }
        }
    }

    let status = child.wait().map_err(|e| format!("FFmpeg wait failed: {}", e))?;

    if !status.success() {
        send_progress(
            &on_event,
            &clip_id,
            0.0,
            "error",
            Some("Final encode failed".to_string()),
            None,
        );
        return Err("Final encode failed".to_string());
    }

    // Cleanup temp files
    let _ = std::fs::remove_file(&segment_path);
    let _ = std::fs::remove_file(&filtered_path);
    let _ = std::fs::remove_file(&concat_path);

    send_progress(
        &on_event,
        &clip_id,
        100.0,
        "done",
        None,
        Some(output_path),
    );

    Ok(())
}

fn send_progress(
    channel: &Channel<ExportProgress>,
    clip_id: &str,
    progress: f64,
    status: &str,
    error: Option<String>,
    output_path: Option<String>,
) {
    let _ = channel.send(ExportProgress {
        clip_id: clip_id.to_string(),
        progress,
        status: status.to_string(),
        error,
        output_path,
    });
}

fn format_start_time(secs: f64) -> String {
    let h = (secs / 3600.0) as u64;
    let m = ((secs % 3600.0) / 60.0) as u64;
    let s = secs % 60.0;
    format!("{:02}:{:02}:{:06.3}", h, m, s)
}

fn format_duration(secs: f64) -> String {
    let h = (secs / 3600.0) as u64;
    let m = ((secs % 3600.0) / 60.0) as u64;
    let s = secs % 60.0;
    format!("{:02}:{:02}:{:06.3}", h, m, s)
}

fn parse_ffmpeg_time(time_str: &str) -> Option<f64> {
    let parts: Vec<&str> = time_str.split(':').collect();
    if parts.len() == 3 {
        let h: f64 = parts[0].parse().ok()?;
        let m: f64 = parts[1].parse().ok()?;
        let s: f64 = parts[2].parse().ok()?;
        Some(h * 3600.0 + m * 60.0 + s)
    } else {
        None
    }
}

fn logo_x_default(_logo_path: &str) -> String {
    "10".to_string()
}

fn logo_y_default(_logo_path: &str) -> String {
    "10".to_string()
}

#[derive(Debug, Serialize, Deserialize)]
struct ExportRequest {
    clip_id: String,
    source_path: String,
    start_time: f64,
    end_time: f64,
    output_path: String,
    logo_enabled: bool,
    logo_path: String,
    text_enabled: bool,
    text: String,
    font_size: u32,
    font_color: String,
    intro_path: String,
    outro_path: String,
}

#[tauri::command]
async fn export_all(
    app: AppHandle,
    clips: Vec<ExportRequest>,
    hw_accel: String,
    on_event: Channel<ExportProgress>,
) -> Result<(), String> {
    for clip in clips {
        let result = export_clip(
            app.clone(),
            clip.clip_id.clone(),
            clip.source_path,
            clip.start_time,
            clip.end_time,
            clip.output_path,
            clip.logo_enabled,
            clip.logo_path,
            clip.text_enabled,
            clip.text,
            clip.font_size,
            clip.font_color,
            clip.intro_path,
            clip.outro_path,
            hw_accel.clone(),
            on_event.clone(),
        )
        .await;

        if let Err(e) = result {
            send_progress(
                &on_event,
                &clip.clip_id,
                0.0,
                "error",
                Some(e),
                None,
            );
        }
    }
    Ok(())
}

#[tauri::command]
async fn save_project(path: String, data: ProjectData) -> Result<(), String> {
    let json = serde_json::to_string_pretty(&data).map_err(|e| e.to_string())?;
    std::fs::write(&path, &json).map_err(|e| format!("Failed to save project: {}", e))?;
    Ok(())
}

#[tauri::command]
async fn load_project(path: String) -> Result<ProjectData, String> {
    let json = std::fs::read_to_string(&path).map_err(|e| format!("Failed to load project: {}", e))?;
    let data: ProjectData =
        serde_json::from_str(&json).map_err(|e| format!("Failed to parse project: {}", e))?;
    Ok(data)
}

#[tauri::command]
async fn open_folder(path: String) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        Command::new("explorer")
            .arg(&path)
            .spawn()
            .map_err(|e| format!("Failed to open folder: {}", e))?;
    }
    #[cfg(target_os = "macos")]
    {
        Command::new("open")
            .arg(&path)
            .spawn()
            .map_err(|e| format!("Failed to open folder: {}", e))?;
    }
    #[cfg(target_os = "linux")]
    {
        Command::new("xdg-open")
            .arg(&path)
            .spawn()
            .map_err(|e| format!("Failed to open folder: {}", e))?;
    }
    Ok(())
}

pub fn run() {
    let hw_accel = detect_hw_accel();

    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_store::Builder::default().build())
        .plugin(
            tauri_plugin_log::Builder::new()
                .level(log::LevelFilter::Info)
                .build(),
        )
        .manage(AppState {
            hw_accel: Mutex::new(hw_accel),
        })
        .invoke_handler(tauri::generate_handler![
            probe_video,
            get_hw_accel,
            export_clip,
            export_all,
            save_project,
            load_project,
            open_folder,
        ])
        .run(tauri::generate_context!())
        .expect("error while running VCutter");
}

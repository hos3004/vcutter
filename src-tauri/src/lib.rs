use std::io::BufRead;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::Mutex;

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x08000000;

const OPENAI_AUDIO_UPLOAD_LIMIT: u64 = 25 * 1024 * 1024;
const TELEGRAM_EXPORT_TARGET_BYTES: u64 = 48 * 1024 * 1024;

fn tool_command(tool_name: &str) -> Command {
    #[cfg(windows)]
    let executable_name = format!("{}.exe", tool_name);
    #[cfg(not(windows))]
    let executable_name = tool_name.to_string();

    let mut candidates = Vec::new();
    if let Ok(exe_path) = std::env::current_exe() {
        if let Some(exe_dir) = exe_path.parent() {
            candidates.push(exe_dir.join(&executable_name));
            candidates.push(exe_dir.join("binaries").join(&executable_name));
        }
    }
    if let Ok(current_dir) = std::env::current_dir() {
        candidates.push(current_dir.join(&executable_name));
        candidates.push(current_dir.join("src-tauri").join("binaries").join(&executable_name));
    }

    let command_path = candidates
        .into_iter()
        .find(|path| path.exists())
        .unwrap_or_else(|| PathBuf::from(tool_name));

    let mut cmd = Command::new(command_path);
    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);
    cmd
}

fn ffmpeg_cmd() -> Command {
    tool_command("ffmpeg")
}

fn ffprobe_cmd() -> Command {
    tool_command("ffprobe")
}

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
    #[serde(default)]
    pub publish_enabled: bool,
    #[serde(default)]
    pub caption: String,
    #[serde(default)]
    pub scheduled_at: String,
    #[serde(default)]
    pub export_status: String,
    #[serde(default)]
    pub exported_file_path: String,
    #[serde(default)]
    pub telegram_queue_item_id: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct SourceVideo {
    pub video: VideoInfo,
    pub clips: Vec<Clip>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct OverlaySettings {
    pub logo_enabled: bool,
    pub logo_path: String,
    #[serde(default)]
    pub logo_preset: String,
    pub logo_x: i32,
    pub logo_y: i32,
    pub text_enabled: bool,
    pub text: String,
    pub font_size: u32,
    pub font_color: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ProjectData {
    #[serde(default)]
    pub source_video: Option<VideoInfo>,
    #[serde(default)]
    pub clips: Vec<Clip>,
    #[serde(default)]
    pub source_videos: Vec<SourceVideo>,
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

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenAITranscriptionRequest {
    pub api_key: String,
    pub file_path: String,
    pub model: String,
    pub language: String,
    pub prompt: String,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenAITranscriptionResult {
    pub provider_id: String,
    pub model: String,
    pub file_path: String,
    pub file_name: String,
    pub file_size: u64,
    pub language: String,
    pub text: String,
    pub raw_json: String,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SpeechmaticsProviderConfig {
    pub api_key: String,
    pub region: String,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SpeechmaticsStartRequest {
    pub api_key: String,
    pub region: String,
    pub file_path: String,
    pub language: String,
    pub operating_point: String,
    pub diarization: String,
    pub enable_punctuation: bool,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SpeechmaticsJobRef {
    pub job_id: String,
    pub region: String,
    pub status: String,
    pub raw_json: String,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SpeechmaticsJobStatusRequest {
    pub api_key: String,
    pub region: String,
    pub job_id: String,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SpeechmaticsJobStatus {
    pub job_id: String,
    pub region: String,
    pub status: String,
    pub duration: Option<f64>,
    pub errors: Vec<String>,
    pub raw_json: String,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NormalizedTranscriptSegment {
    pub id: String,
    pub source_video_id: String,
    pub start_ms: u64,
    pub end_ms: u64,
    pub text: String,
    pub language: Option<String>,
    pub confidence: Option<f64>,
    pub speaker_id: Option<String>,
    pub provider_segment_id: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NormalizedPromptContentSegment {
    pub id: String,
    pub source_video_id: String,
    pub start_ms: u64,
    pub end_ms: u64,
    pub text: String,
    pub source: String,
    pub evidence_ids: Vec<String>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SpeechmaticsTranscriptResult {
    pub provider_id: String,
    pub job_id: String,
    pub region: String,
    pub language: String,
    pub text: String,
    pub transcript: Vec<NormalizedTranscriptSegment>,
    pub prompt_content: Vec<NormalizedPromptContentSegment>,
    pub raw_json: String,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SpeechmaticsUsageResult {
    pub provider_id: String,
    pub region: String,
    pub raw_json: String,
    pub summary: String,
}

struct AppState {
    hw_accel: Mutex<String>,
}

fn encoder_smoke_test(encoder: &str) -> bool {
    ffmpeg_cmd()
        .args([
            "-hide_banner",
            "-loglevel",
            "error",
            "-f",
            "lavfi",
            "-i",
            "color=c=black:s=16x16:d=0.1",
            "-frames:v",
            "1",
            "-c:v",
            encoder,
            "-pix_fmt",
            "yuv420p",
            "-f",
            "null",
            "-",
        ])
        .stdout(Stdio::null())
        .stderr(Stdio::piped())
        .output()
        .map(|output| output.status.success())
        .unwrap_or(false)
}

fn detect_hw_accel() -> String {
    let encoders = ffmpeg_cmd()
        .args(["-hide_banner", "-encoders"])
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .output()
        .ok();
    if let Some(output) = encoders {
        let stdout = String::from_utf8_lossy(&output.stdout);
        if stdout.contains("h264_nvenc") && encoder_smoke_test("h264_nvenc") {
            return "nvenc".to_string();
        }
        if stdout.contains("h264_videotoolbox") && encoder_smoke_test("h264_videotoolbox") {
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

fn summarize_stderr(stderr: &[u8]) -> String {
    let text = String::from_utf8_lossy(stderr);
    let trimmed = text.trim();
    if trimmed.len() > 4000 {
        trimmed
            .chars()
            .rev()
            .take(4000)
            .collect::<String>()
            .chars()
            .rev()
            .collect()
    } else {
        trimmed.to_string()
    }
}

fn media_mime_type(path: &Path) -> Result<&'static str, String> {
    match path
        .extension()
        .and_then(|extension| extension.to_str())
        .map(|extension| extension.to_ascii_lowercase())
        .as_deref()
    {
        Some("mp3") | Some("mpeg") | Some("mpga") => Ok("audio/mpeg"),
        Some("mp4") => Ok("video/mp4"),
        Some("m4a") => Ok("audio/mp4"),
        Some("wav") => Ok("audio/wav"),
        Some("webm") => Ok("audio/webm"),
        _ => Err("Unsupported file type. Use mp3, mp4, mpeg, mpga, m4a, wav, or webm.".to_string()),
    }
}

fn speechmatics_base_url(region: &str) -> Result<&'static str, String> {
    match region {
        "eu1" => Ok("https://eu1.asr.api.speechmatics.com"),
        "us1" => Ok("https://us1.asr.api.speechmatics.com"),
        "au1" => Ok("https://au1.asr.api.speechmatics.com"),
        _ => Err("Unsupported Speechmatics region. Use EU1, US1, or AU1.".to_string()),
    }
}

fn speechmatics_media_mime_type(path: &Path) -> Result<&'static str, String> {
    match path
        .extension()
        .and_then(|extension| extension.to_str())
        .map(|extension| extension.to_ascii_lowercase())
        .as_deref()
    {
        Some("wav") => Ok("audio/wav"),
        Some("mp3") | Some("mpeg") => Ok("audio/mpeg"),
        Some("aac") => Ok("audio/aac"),
        Some("ogg") => Ok("audio/ogg"),
        Some("amr") => Ok("audio/amr"),
        Some("m4a") => Ok("audio/mp4"),
        Some("mp4") => Ok("video/mp4"),
        Some("flac") => Ok("audio/flac"),
        _ => Err("Unsupported Speechmatics file type. Use wav, mp3, aac, ogg, mpeg, amr, m4a, mp4, or flac.".to_string()),
    }
}

fn clean_api_key(api_key: &str) -> Result<String, String> {
    let trimmed = api_key.trim();
    if trimmed.is_empty() {
        return Err("API key is required.".to_string());
    }
    Ok(trimmed.to_string())
}

fn format_api_error(prefix: &str, status: reqwest::StatusCode, body: &str) -> String {
    let message = serde_json::from_str::<serde_json::Value>(body)
        .ok()
        .and_then(|value| {
            value["error"]
                .as_str()
                .or_else(|| value["error"]["message"].as_str())
                .or_else(|| value["message"].as_str())
                .map(|text| text.to_string())
        })
        .unwrap_or_else(|| body.chars().take(500).collect::<String>());
    format!("{} failed ({}): {}", prefix, status, message)
}

fn speechmatics_job_id(value: &serde_json::Value) -> Option<String> {
    value["id"]
        .as_str()
        .or_else(|| value["job"]["id"].as_str())
        .map(|id| id.to_string())
}

fn speechmatics_job_status_value(value: &serde_json::Value) -> String {
    value["status"]
        .as_str()
        .or_else(|| value["job"]["status"].as_str())
        .unwrap_or("unknown")
        .to_string()
}

fn speechmatics_job_duration(value: &serde_json::Value) -> Option<f64> {
    value["duration"]
        .as_f64()
        .or_else(|| value["job"]["duration"].as_f64())
}

fn speechmatics_job_errors(value: &serde_json::Value) -> Vec<String> {
    let errors = value["errors"]
        .as_array()
        .or_else(|| value["job"]["errors"].as_array());

    errors
        .map(|items| {
            items
                .iter()
                .filter_map(|item| {
                    item["message"]
                        .as_str()
                        .or_else(|| item.as_str())
                        .map(|message| message.to_string())
                })
                .collect()
        })
        .unwrap_or_default()
}

fn seconds_to_ms(value: f64) -> u64 {
    if !value.is_finite() || value <= 0.0 {
        return 0;
    }
    (value * 1000.0).round() as u64
}

fn append_transcript_token(text: &mut String, content: &str, attaches_to: Option<&str>) {
    if content.trim().is_empty() {
        return;
    }

    if text.is_empty() || attaches_to == Some("previous") || [".", ",", "!", "?", ":", ";", "،", "؟"].contains(&content) {
        text.push_str(content);
    } else {
        text.push(' ');
        text.push_str(content);
    }
}

fn normalize_speechmatics_transcript(
    job_id: &str,
    region: &str,
    transcript_json: &serde_json::Value,
) -> (String, Vec<NormalizedTranscriptSegment>, Vec<NormalizedPromptContentSegment>, String) {
    let mut full_text = String::new();
    let mut segments = Vec::new();
    let mut prompt_content = Vec::new();
    let mut current_text = String::new();
    let mut current_start_ms: Option<u64> = None;
    let mut current_end_ms: u64 = 0;
    let mut current_speaker: Option<String> = None;
    let mut current_language: Option<String> = None;
    let mut confidence_sum = 0.0;
    let mut confidence_count = 0.0;

    let results = transcript_json["results"].as_array().cloned().unwrap_or_default();

    for item in results {
        let alternative = item["alternatives"].as_array().and_then(|alts| alts.first());
        let Some(alternative) = alternative else {
            continue;
        };

        let content = alternative["content"].as_str().unwrap_or("");
        let item_type = item["type"].as_str().unwrap_or("");
        let start_ms = seconds_to_ms(item["start_time"].as_f64().unwrap_or(0.0));
        let end_ms = seconds_to_ms(item["end_time"].as_f64().unwrap_or(item["start_time"].as_f64().unwrap_or(0.0)));
        let speaker = alternative["speaker"].as_str().map(|speaker| speaker.to_string());
        let language = alternative["language"].as_str().map(|language| language.to_string());
        let confidence = alternative["confidence"].as_f64();
        let attaches_to = item["attaches_to"].as_str();

        append_transcript_token(&mut full_text, content, attaches_to);

        if current_start_ms.is_none() {
            current_start_ms = Some(start_ms);
        }

        let speaker_changed = item_type == "word"
            && current_speaker.is_some()
            && speaker.is_some()
            && current_speaker != speaker;

        if speaker_changed && !current_text.trim().is_empty() {
            push_speechmatics_segment(
                job_id,
                region,
                &mut segments,
                &mut prompt_content,
                current_start_ms.unwrap_or(0),
                current_end_ms,
                &current_text,
                current_language.clone(),
                current_speaker.clone(),
                confidence_sum,
                confidence_count,
            );
            current_text.clear();
            current_start_ms = Some(start_ms);
            confidence_sum = 0.0;
            confidence_count = 0.0;
        }

        append_transcript_token(&mut current_text, content, attaches_to);
        current_end_ms = end_ms;
        if speaker.is_some() {
            current_speaker = speaker;
        }
        if language.is_some() {
            current_language = language;
        }
        if let Some(confidence) = confidence {
            confidence_sum += confidence;
            confidence_count += 1.0;
        }

        if item["is_eos"].as_bool().unwrap_or(false) && !current_text.trim().is_empty() {
            push_speechmatics_segment(
                job_id,
                region,
                &mut segments,
                &mut prompt_content,
                current_start_ms.unwrap_or(0),
                current_end_ms,
                &current_text,
                current_language.clone(),
                current_speaker.clone(),
                confidence_sum,
                confidence_count,
            );
            current_text.clear();
            current_start_ms = None;
            confidence_sum = 0.0;
            confidence_count = 0.0;
        }
    }

    if !current_text.trim().is_empty() {
        push_speechmatics_segment(
            job_id,
            region,
            &mut segments,
            &mut prompt_content,
            current_start_ms.unwrap_or(0),
            current_end_ms,
            &current_text,
            current_language,
            current_speaker,
            confidence_sum,
            confidence_count,
        );
    }

    let language = segments
        .iter()
        .find_map(|segment| segment.language.clone())
        .unwrap_or_else(|| "ar".to_string());

    (full_text, segments, prompt_content, language)
}

#[allow(clippy::too_many_arguments)]
fn push_speechmatics_segment(
    job_id: &str,
    region: &str,
    segments: &mut Vec<NormalizedTranscriptSegment>,
    prompt_content: &mut Vec<NormalizedPromptContentSegment>,
    start_ms: u64,
    end_ms: u64,
    text: &str,
    language: Option<String>,
    speaker_id: Option<String>,
    confidence_sum: f64,
    confidence_count: f64,
) {
    let index = segments.len() + 1;
    let id = format!("speechmatics-{}-segment-{}", job_id, index);
    let confidence = if confidence_count > 0.0 {
        Some(confidence_sum / confidence_count)
    } else {
        None
    };

    segments.push(NormalizedTranscriptSegment {
        id: id.clone(),
        source_video_id: job_id.to_string(),
        start_ms,
        end_ms,
        text: text.trim().to_string(),
        language,
        confidence,
        speaker_id,
        provider_segment_id: Some(format!("{}:{}", region, index)),
    });

    prompt_content.push(NormalizedPromptContentSegment {
        id: format!("speechmatics-{}-prompt-{}", job_id, index),
        source_video_id: job_id.to_string(),
        start_ms,
        end_ms,
        text: text.trim().to_string(),
        source: "transcript".to_string(),
        evidence_ids: vec![id],
    });
}

fn run_ffmpeg_step(args: &[String], step_name: &str) -> Result<(), String> {
    let output = ffmpeg_cmd()
        .args(args)
        .stdout(Stdio::null())
        .stderr(Stdio::piped())
        .output()
        .map_err(|e| format!("Failed to run FFmpeg for {}: {}", step_name, e))?;

    if !output.status.success() {
        let stderr = summarize_stderr(&output.stderr);
        return Err(format!("{} failed. FFmpeg said: {}", step_name, stderr));
    }

    Ok(())
}

fn cleanup_export_temp_files(paths: &[&Path]) {
    for path in paths {
        if path.exists() {
            let _ = std::fs::remove_file(path);
        }
    }
}

fn run_direct_copy_export(
    source_path: &str,
    start_time: f64,
    duration: f64,
    output_path: &str,
    clip_id: &str,
    on_event: &Channel<ExportProgress>,
) -> Result<(), String> {
    send_progress(on_event, clip_id, 0.0, "exporting", None, None);

    let args = vec![
        "-y".to_string(),
        "-ss".to_string(),
        format_start_time(start_time),
        "-i".to_string(),
        source_path.to_string(),
        "-to".to_string(),
        format_duration(duration),
        "-map".to_string(),
        "0:v:0?".to_string(),
        "-map".to_string(),
        "0:a?".to_string(),
        "-sn".to_string(),
        "-dn".to_string(),
        "-c".to_string(),
        "copy".to_string(),
        "-avoid_negative_ts".to_string(),
        "make_zero".to_string(),
        "-movflags".to_string(),
        "+faststart".to_string(),
        "-progress".to_string(),
        "pipe:2".to_string(),
        "-nostats".to_string(),
        output_path.to_string(),
    ];

    let mut child = ffmpeg_cmd()
        .args(&args)
        .stdout(Stdio::null())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("Failed to spawn FFmpeg: {}", e))?;

    let stderr = child.stderr.take().unwrap();
    let reader = std::io::BufReader::new(stderr);
    let mut final_stderr = String::new();

    for line in reader.lines() {
        if let Ok(line) = line {
            final_stderr.push_str(&line);
            final_stderr.push('\n');
            if let Some(secs) = parse_ffmpeg_progress_seconds(&line) {
                let progress = (secs / duration * 99.0).clamp(0.0, 99.0);
                send_progress(on_event, clip_id, progress, "exporting", None, None);
            }
        }
    }

    let status = child
        .wait()
        .map_err(|e| format!("FFmpeg wait failed: {}", e))?;

    if !status.success() {
        let error = if final_stderr.trim().is_empty() {
            "Fast copy export failed".to_string()
        } else {
            format!("Fast copy export failed. FFmpeg said: {}", final_stderr.trim())
        };
        send_progress(on_event, clip_id, 0.0, "error", Some(error.clone()), None);
        return Err(error);
    }

    send_progress(
        on_event,
        clip_id,
        100.0,
        "done",
        None,
        Some(output_path.to_string()),
    );

    Ok(())
}

fn unique_output_path(requested_path: &str) -> PathBuf {
    let path = PathBuf::from(requested_path);
    if !path.exists() {
        return path;
    }

    let parent = path.parent().map(Path::to_path_buf).unwrap_or_default();
    let stem = path
        .file_stem()
        .and_then(|value| value.to_str())
        .unwrap_or("video");
    let extension = path
        .extension()
        .and_then(|value| value.to_str())
        .unwrap_or("mp4");

    for index in 2..10_000 {
        let file_name = format!("{}_{}.{}", stem, index, extension);
        let candidate = parent.join(file_name);
        if !candidate.exists() {
            return candidate;
        }
    }

    let fallback = format!(
        "{}_{}.{}",
        stem,
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|duration| duration.as_millis())
            .unwrap_or(0),
        extension
    );
    parent.join(fallback)
}

fn escape_drawtext_value(value: &str) -> String {
    value
        .replace('\\', "\\\\")
        .replace(':', "\\:")
        .replace('\'', "\\'")
        .replace('%', "\\%")
        .replace('[', "\\[")
        .replace(']', "\\]")
        .replace('\n', "\\n")
        .replace('\r', "")
}

#[tauri::command]
async fn probe_video(path: String) -> Result<VideoInfo, String> {
    let output = ffprobe_cmd()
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
        .map_err(|e| {
            format!(
                "Failed to run ffprobe: {}. Is ffprobe installed and in PATH?",
                e
            )
        })?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err(format!("ffprobe failed: {}", stderr));
    }

    let stdout = String::from_utf8_lossy(&output.stdout);
    let parsed: FfprobeOutput = serde_json::from_str(&stdout)
        .map_err(|e| format!("Failed to parse ffprobe output: {}", e))?;

    let streams = parsed.streams.unwrap_or_default();
    let video_stream = streams
        .iter()
        .find(|s| s.codec_type.as_deref() == Some("video"));
    let audio_stream = streams
        .iter()
        .find(|s| s.codec_type.as_deref() == Some("audio"));

    let video = video_stream.ok_or_else(|| "No video stream found".to_string())?;

    let duration = parsed
        .format
        .as_ref()
        .and_then(|f| f.duration.as_ref())
        .and_then(|d| d.parse::<f64>().ok())
        .unwrap_or(0.0);

    let fps = video.r_frame_rate.as_deref().map(parse_fps).unwrap_or(0.0);

    Ok(VideoInfo {
        path,
        duration,
        width: video.width.unwrap_or(0),
        height: video.height.unwrap_or(0),
        fps,
        codec: video
            .codec_name
            .clone()
            .unwrap_or_else(|| "unknown".to_string()),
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
async fn ai_openai_transcribe(
    request: OpenAITranscriptionRequest,
) -> Result<OpenAITranscriptionResult, String> {
    if request.api_key.trim().is_empty() {
        return Err("OpenAI API key is required.".to_string());
    }

    if request.file_path.trim().is_empty() {
        return Err("Select a media file first.".to_string());
    }

    let path = PathBuf::from(&request.file_path);
    if !path.exists() {
        return Err(format!("File not found: {}", request.file_path));
    }

    let metadata = std::fs::metadata(&path).map_err(|e| format!("Cannot read file: {}", e))?;
    let file_size = metadata.len();
    if file_size > OPENAI_AUDIO_UPLOAD_LIMIT {
        return Err(format!(
            "File is too large for this OpenAI transcription test ({} MB). Maximum is 25 MB.",
            file_size / (1024 * 1024)
        ));
    }

    let mime_type = media_mime_type(&path)?;
    let file_name = path
        .file_name()
        .and_then(|name| name.to_str())
        .unwrap_or("media")
        .to_string();

    let file_bytes = tokio::fs::read(&path)
        .await
        .map_err(|e| format!("Failed to read media file: {}", e))?;

    let part = reqwest::multipart::Part::bytes(file_bytes)
        .file_name(file_name.clone())
        .mime_str(mime_type)
        .map_err(|e| format!("Failed to prepare media upload: {}", e))?;

    let mut form = reqwest::multipart::Form::new()
        .part("file", part)
        .text("model", request.model.clone())
        .text("response_format", "json");

    if !request.language.trim().is_empty() {
        form = form.text("language", request.language.trim().to_string());
    }

    if !request.prompt.trim().is_empty() {
        form = form.text("prompt", request.prompt.trim().to_string());
    }

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(180))
        .build()
        .map_err(|e| format!("Failed to create HTTP client: {}", e))?;

    let resp = client
        .post("https://api.openai.com/v1/audio/transcriptions")
        .bearer_auth(request.api_key.trim())
        .multipart(form)
        .send()
        .await
        .map_err(|e| format!("OpenAI request failed: {}", e))?;

    let status = resp.status();
    let body_text = resp
        .text()
        .await
        .map_err(|e| format!("Failed to read OpenAI response: {}", e))?;

    let body_json: serde_json::Value = serde_json::from_str(&body_text)
        .map_err(|_| format!("OpenAI returned a non-JSON response: {}", body_text))?;

    if !status.is_success() {
        let message = body_json["error"]["message"]
            .as_str()
            .unwrap_or("Unknown OpenAI API error");
        return Err(format!("OpenAI API error: {}", message));
    }

    let text = body_json["text"].as_str().unwrap_or("").to_string();
    if text.trim().is_empty() {
        return Err("OpenAI response did not include transcript text.".to_string());
    }

    let raw_json = serde_json::to_string_pretty(&body_json)
        .map_err(|e| format!("Failed to format OpenAI response: {}", e))?;

    Ok(OpenAITranscriptionResult {
        provider_id: "openai".to_string(),
        model: request.model,
        file_path: request.file_path,
        file_name,
        file_size,
        language: request.language,
        text,
        raw_json,
    })
}

#[tauri::command]
async fn test_speechmatics_connection(
    config: SpeechmaticsProviderConfig,
) -> Result<SpeechmaticsJobStatus, String> {
    let api_key = clean_api_key(&config.api_key)?;
    let base_url = speechmatics_base_url(&config.region)?;
    let url = format!("{}/v2/jobs", base_url);

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(30))
        .build()
        .map_err(|e| format!("Failed to create HTTP client: {}", e))?;

    let resp = client
        .get(&url)
        .bearer_auth(api_key)
        .send()
        .await
        .map_err(|e| format!("Speechmatics connection failed: {}", e))?;

    let status = resp.status();
    let body_text = resp
        .text()
        .await
        .map_err(|e| format!("Failed to read Speechmatics response: {}", e))?;

    if !status.is_success() {
        return Err(format_api_error("Speechmatics connection test", status, &body_text));
    }

    Ok(SpeechmaticsJobStatus {
        job_id: "connection-test".to_string(),
        region: config.region,
        status: "connected".to_string(),
        duration: None,
        errors: Vec::new(),
        raw_json: body_text,
    })
}

#[tauri::command]
async fn start_speechmatics_batch_transcription(
    request: SpeechmaticsStartRequest,
) -> Result<SpeechmaticsJobRef, String> {
    let api_key = clean_api_key(&request.api_key)?;
    let base_url = speechmatics_base_url(&request.region)?;
    let path = PathBuf::from(&request.file_path);

    if !path.exists() {
        return Err(format!("File not found: {}", request.file_path));
    }

    let metadata = std::fs::metadata(&path).map_err(|e| format!("Cannot read file: {}", e))?;
    if metadata.len() >= 1024 * 1024 * 1024 {
        return Err("Speechmatics Batch SaaS rejects direct uploads of 1 GB or larger. Use a smaller sample for this benchmark phase.".to_string());
    }

    let mime_type = speechmatics_media_mime_type(&path)?;
    let file_name = path
        .file_name()
        .and_then(|name| name.to_str())
        .unwrap_or("media")
        .to_string();
    let file_bytes = tokio::fs::read(&path)
        .await
        .map_err(|e| format!("Failed to read media file: {}", e))?;

    let mut transcription_config = serde_json::json!({
        "language": request.language.trim(),
        "operating_point": request.operating_point,
        "diarization": request.diarization,
    });

    if !request.enable_punctuation {
        transcription_config["punctuation_overrides"] = serde_json::json!({
            "permitted_marks": []
        });
    }

    let config = serde_json::json!({
        "type": "transcription",
        "transcription_config": transcription_config
    });

    let part = reqwest::multipart::Part::bytes(file_bytes)
        .file_name(file_name)
        .mime_str(mime_type)
        .map_err(|e| format!("Failed to prepare Speechmatics upload: {}", e))?;

    let form = reqwest::multipart::Form::new()
        .part("data_file", part)
        .text("config", config.to_string());

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(300))
        .build()
        .map_err(|e| format!("Failed to create HTTP client: {}", e))?;

    let resp = client
        .post(format!("{}/v2/jobs", base_url))
        .bearer_auth(api_key)
        .multipart(form)
        .send()
        .await
        .map_err(|e| format!("Speechmatics upload failed: {}", e))?;

    let status = resp.status();
    let body_text = resp
        .text()
        .await
        .map_err(|e| format!("Failed to read Speechmatics response: {}", e))?;

    if !status.is_success() {
        return Err(format_api_error("Speechmatics job creation", status, &body_text));
    }

    let body_json: serde_json::Value = serde_json::from_str(&body_text)
        .map_err(|_| format!("Speechmatics returned non-JSON response: {}", body_text))?;
    let job_id = speechmatics_job_id(&body_json)
        .ok_or_else(|| format!("Speechmatics response did not include a job id: {}", body_text))?;

    Ok(SpeechmaticsJobRef {
        job_id,
        region: request.region,
        status: speechmatics_job_status_value(&body_json),
        raw_json: serde_json::to_string_pretty(&body_json).unwrap_or(body_text),
    })
}

#[tauri::command]
async fn get_speechmatics_job_status(
    request: SpeechmaticsJobStatusRequest,
) -> Result<SpeechmaticsJobStatus, String> {
    let api_key = clean_api_key(&request.api_key)?;
    let base_url = speechmatics_base_url(&request.region)?;
    let url = format!("{}/v2/jobs/{}", base_url, request.job_id);

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(30))
        .build()
        .map_err(|e| format!("Failed to create HTTP client: {}", e))?;

    let resp = client
        .get(&url)
        .bearer_auth(api_key)
        .send()
        .await
        .map_err(|e| format!("Speechmatics status request failed: {}", e))?;

    let status = resp.status();
    let body_text = resp
        .text()
        .await
        .map_err(|e| format!("Failed to read Speechmatics status: {}", e))?;

    if !status.is_success() {
        return Err(format_api_error("Speechmatics job status", status, &body_text));
    }

    let body_json: serde_json::Value = serde_json::from_str(&body_text)
        .map_err(|_| format!("Speechmatics returned non-JSON status: {}", body_text))?;

    Ok(SpeechmaticsJobStatus {
        job_id: request.job_id,
        region: request.region,
        status: speechmatics_job_status_value(&body_json),
        duration: speechmatics_job_duration(&body_json),
        errors: speechmatics_job_errors(&body_json),
        raw_json: serde_json::to_string_pretty(&body_json).unwrap_or(body_text),
    })
}

#[tauri::command]
async fn fetch_speechmatics_transcript(
    request: SpeechmaticsJobStatusRequest,
) -> Result<SpeechmaticsTranscriptResult, String> {
    let api_key = clean_api_key(&request.api_key)?;
    let base_url = speechmatics_base_url(&request.region)?;
    let url = format!("{}/v2/jobs/{}/transcript?format=json-v2", base_url, request.job_id);

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(120))
        .build()
        .map_err(|e| format!("Failed to create HTTP client: {}", e))?;

    let resp = client
        .get(&url)
        .bearer_auth(api_key)
        .send()
        .await
        .map_err(|e| format!("Speechmatics transcript request failed: {}", e))?;

    let status = resp.status();
    let body_text = resp
        .text()
        .await
        .map_err(|e| format!("Failed to read Speechmatics transcript: {}", e))?;

    if !status.is_success() {
        return Err(format_api_error("Speechmatics transcript fetch", status, &body_text));
    }

    let body_json: serde_json::Value = serde_json::from_str(&body_text)
        .map_err(|_| format!("Speechmatics returned non-JSON transcript: {}", body_text))?;
    let (text, transcript, prompt_content, language) =
        normalize_speechmatics_transcript(&request.job_id, &request.region, &body_json);

    Ok(SpeechmaticsTranscriptResult {
        provider_id: "speechmatics".to_string(),
        job_id: request.job_id,
        region: request.region,
        language,
        text,
        transcript,
        prompt_content,
        raw_json: serde_json::to_string_pretty(&body_json).unwrap_or(body_text),
    })
}

#[tauri::command]
async fn get_speechmatics_usage(
    config: SpeechmaticsProviderConfig,
) -> Result<SpeechmaticsUsageResult, String> {
    let api_key = clean_api_key(&config.api_key)?;
    let base_url = speechmatics_base_url(&config.region)?;
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(30))
        .build()
        .map_err(|e| format!("Failed to create HTTP client: {}", e))?;

    let resp = client
        .get(format!("{}/v2/usage", base_url))
        .bearer_auth(api_key)
        .send()
        .await
        .map_err(|e| format!("Speechmatics usage request failed: {}", e))?;

    let status = resp.status();
    let body_text = resp
        .text()
        .await
        .map_err(|e| format!("Failed to read Speechmatics usage response: {}", e))?;

    if !status.is_success() {
        return Err(format_api_error("Speechmatics usage", status, &body_text));
    }

    let summary = serde_json::from_str::<serde_json::Value>(&body_text)
        .ok()
        .and_then(|value| value["summary"].as_array().map(|summary| format!("{} usage rows returned", summary.len())))
        .unwrap_or_else(|| "Usage response received. Review raw JSON for account-specific fields.".to_string());

    Ok(SpeechmaticsUsageResult {
        provider_id: "speechmatics".to_string(),
        region: config.region,
        raw_json: body_text,
        summary,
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
    logo_preset: String,
    text_enabled: bool,
    text: String,
    font_size: u32,
    font_color: String,
    intro_path: String,
    outro_path: String,
    export_profile: String,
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
    let final_output_path = unique_output_path(&output_path);
    let final_output_path_string = final_output_path.to_string_lossy().to_string();

    let duration = end_time - start_time;
    if duration <= 0.0 {
        return Err("End time must be greater than start time".to_string());
    }
    let logo_path = resolve_logo_path(&app, &logo_path, &logo_preset);
    let telegram_optimized = export_profile == "telegram";
    let original_quality = export_profile == "original";
    let medium_quality = export_profile == "medium";
    let compressed_quality = export_profile == "compressed";
    let medium_video_kbps = 1800_u32;
    let medium_audio_kbps = 128_u32;
    let has_logo = logo_enabled && !logo_path.is_empty();
    let has_text = text_enabled && !text.is_empty();
    let has_intro = !intro_path.is_empty();
    let has_outro = !outro_path.is_empty();

    if original_quality && !has_logo && !has_text && !has_intro && !has_outro {
        return run_direct_copy_export(
            &source_path,
            start_time,
            duration,
            &final_output_path_string,
            &clip_id,
            &on_event,
        );
    }

    // Step 1: Extract segment
    send_progress(&on_event, &clip_id, 0.0, "exporting", None, None);
    let segment_args = vec![
        "-y".to_string(),
        "-ss".to_string(),
        format_start_time(start_time),
        "-i".to_string(),
        source_path.clone(),
        "-to".to_string(),
        format_duration(duration),
        "-map".to_string(),
        "0:v:0?".to_string(),
        "-map".to_string(),
        "0:a?".to_string(),
        "-sn".to_string(),
        "-dn".to_string(),
        "-c".to_string(),
        "copy".to_string(),
        "-avoid_negative_ts".to_string(),
        "make_zero".to_string(),
        segment_path.to_string_lossy().to_string(),
    ];
    if let Err(e) = run_ffmpeg_step(&segment_args, "segment extraction") {
        cleanup_export_temp_files(&[&segment_path, &filtered_path, &concat_path]);
        return Err(e);
    }
    send_progress(&on_event, &clip_id, 20.0, "exporting", None, None);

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

        let text_filter = if has_text {
            Some(format!(
                "drawtext=text='{}':fontsize={}:fontcolor={}:x=10:y=10",
                escape_drawtext_value(&text),
                font_size,
                escape_drawtext_value(&font_color)
            ))
        } else {
            None
        };

        let is_watan_logo = logo_preset == "watan";

        if has_logo && has_text {
            let filter_complex = format!(
                "{};[v0]{}[v]",
                logo_filter("v0", is_watan_logo, &logo_path),
                text_filter.as_ref().unwrap()
            );
            args.push("-filter_complex".to_string());
            args.push(filter_complex);
            args.push("-map".to_string());
            args.push("[v]".to_string());
            args.push("-map".to_string());
            args.push("0:a?".to_string());
        } else if has_logo {
            let filter_complex = logo_filter("v", is_watan_logo, &logo_path);
            args.push("-filter_complex".to_string());
            args.push(filter_complex);
            args.push("-map".to_string());
            args.push("[v]".to_string());
            args.push("-map".to_string());
            args.push("0:a?".to_string());
        } else if let Some(filter) = text_filter {
            args.push("-vf".to_string());
            args.push(filter);
        }

        args.push("-c:v".to_string());
        args.push("libx264".to_string());
        args.push("-preset".to_string());
        args.push("medium".to_string());
        args.push("-crf".to_string());
        args.push("23".to_string());
        args.push("-pix_fmt".to_string());
        args.push("yuv420p".to_string());
        args.push("-c:a".to_string());
        args.push("aac".to_string());
        args.push("-b:a".to_string());
        args.push("192k".to_string());
        args.push(filtered_path.to_str().unwrap().to_string());

        if let Err(e) = run_ffmpeg_step(&args, "filtering") {
            cleanup_export_temp_files(&[&segment_path, &filtered_path, &concat_path]);
            return Err(e);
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
        concat_content.push_str(&format!(
            "file '{}'\n",
            current_input.replace('\'', "'\\''")
        ));
        if has_outro {
            concat_content.push_str(&format!("file '{}'\n", outro_path.replace('\'', "'\\''")));
        }
        std::fs::write(&concat_file, &concat_content)
            .map_err(|e| format!("Failed to write concat file: {}", e))?;

        let concat_args = vec![
            "-y".to_string(),
            "-f".to_string(),
            "concat".to_string(),
            "-safe".to_string(),
            "0".to_string(),
            "-i".to_string(),
            concat_file.to_string_lossy().to_string(),
            "-c".to_string(),
            "copy".to_string(),
            concat_path.to_string_lossy().to_string(),
        ];
        if let Err(e) = run_ffmpeg_step(&concat_args, "intro/outro concat") {
            cleanup_export_temp_files(&[&segment_path, &filtered_path, &concat_path, &concat_file]);
            return Err(e);
        }
        let _ = std::fs::remove_file(&concat_file);
        send_progress(&on_event, &clip_id, 65.0, "exporting", None, None);
        concat_path.to_str().unwrap().to_string()
    } else {
        current_input
    };

    // Step 4: Final encode
    send_progress(&on_event, &clip_id, 70.0, "exporting", None, None);

    let encoder = if compressed_quality {
        "libx264"
    } else {
        match hw_accel.as_str() {
            "nvenc" => "h264_nvenc",
            "videotoolbox" => "h264_videotoolbox",
            _ => "libx264",
        }
    };

    let mut encode_args = vec!["-y".to_string(), "-i".to_string(), final_input.clone()];
    let telegram_bitrates = if telegram_optimized {
        Some(calculate_telegram_bitrates(duration)?)
    } else {
        None
    };

    match encoder {
        "h264_nvenc" => {
            encode_args.extend_from_slice(&[
                "-c:v".to_string(),
                "h264_nvenc".to_string(),
                "-preset".to_string(),
                "medium".to_string(),
            ]);
            if let Some((video_kbps, _audio_kbps)) = telegram_bitrates {
                encode_args.extend_from_slice(&[
                    "-b:v".to_string(),
                    format!("{}k", video_kbps),
                    "-maxrate".to_string(),
                    format!("{}k", video_kbps),
                    "-bufsize".to_string(),
                    format!("{}k", video_kbps * 2),
                ]);
            } else if medium_quality {
                encode_args.extend_from_slice(&[
                    "-b:v".to_string(),
                    format!("{}k", medium_video_kbps),
                    "-maxrate".to_string(),
                    format!("{}k", medium_video_kbps),
                    "-bufsize".to_string(),
                    format!("{}k", medium_video_kbps * 2),
                ]);
            } else {
                encode_args.extend_from_slice(&[
                    "-cq".to_string(),
                    if original_quality { "22" } else { "23" }.to_string(),
                ]);
            }
        }
        "h264_videotoolbox" => {
            encode_args.extend_from_slice(&[
                "-c:v".to_string(),
                "h264_videotoolbox".to_string(),
                "-allow_sw".to_string(),
                "1".to_string(),
            ]);
            if let Some((video_kbps, _audio_kbps)) = telegram_bitrates {
                encode_args.extend_from_slice(&[
                    "-b:v".to_string(),
                    format!("{}k", video_kbps),
                    "-maxrate".to_string(),
                    format!("{}k", video_kbps),
                ]);
            } else if medium_quality {
                encode_args.extend_from_slice(&[
                    "-b:v".to_string(),
                    format!("{}k", medium_video_kbps),
                    "-maxrate".to_string(),
                    format!("{}k", medium_video_kbps),
                ]);
            } else {
                encode_args.extend_from_slice(&[
                    "-quality".to_string(),
                    if original_quality { "85" } else { "70" }.to_string(),
                ]);
            }
        }
        _ => {
            encode_args.extend_from_slice(&[
                "-c:v".to_string(),
                "libx264".to_string(),
                "-preset".to_string(),
                if compressed_quality { "slow" } else { "medium" }.to_string(),
            ]);
            if let Some((video_kbps, _audio_kbps)) = telegram_bitrates {
                encode_args.extend_from_slice(&[
                    "-b:v".to_string(),
                    format!("{}k", video_kbps),
                    "-maxrate".to_string(),
                    format!("{}k", video_kbps),
                    "-bufsize".to_string(),
                    format!("{}k", video_kbps * 2),
                ]);
            } else if medium_quality {
                encode_args.extend_from_slice(&[
                    "-b:v".to_string(),
                    format!("{}k", medium_video_kbps),
                    "-maxrate".to_string(),
                    format!("{}k", medium_video_kbps),
                    "-bufsize".to_string(),
                    format!("{}k", medium_video_kbps * 2),
                ]);
            } else {
                encode_args.extend_from_slice(&[
                    "-crf".to_string(),
                    (if compressed_quality {
                        "28"
                    } else if original_quality {
                        "22"
                    } else {
                        "23"
                    })
                    .to_string(),
                ]);
            }
        }
    }

    if telegram_optimized || medium_quality || compressed_quality {
        encode_args.extend_from_slice(&[
            "-vf".to_string(),
            "scale=w=min(1280\\,iw):h=min(720\\,ih):force_original_aspect_ratio=decrease".to_string(),
        ]);
    }

    let audio_bitrate = telegram_bitrates
        .map(|(_, audio_kbps)| format!("{}k", audio_kbps))
        .unwrap_or_else(|| {
            if medium_quality {
                format!("{}k", medium_audio_kbps)
            } else if compressed_quality {
                "96k".to_string()
            } else {
                "192k".to_string()
            }
        });

    encode_args.extend_from_slice(&[
        "-pix_fmt".to_string(),
        "yuv420p".to_string(),
        "-c:a".to_string(),
        "aac".to_string(),
        "-b:a".to_string(),
        audio_bitrate,
        "-movflags".to_string(),
        "+faststart".to_string(),
        "-progress".to_string(),
        "pipe:2".to_string(),
        "-nostats".to_string(),
        final_output_path_string.clone(),
    ]);

    let mut child = ffmpeg_cmd()
        .args(&encode_args)
        .stdout(Stdio::null())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("Failed to spawn FFmpeg: {}", e))?;

    let stderr = child.stderr.take().unwrap();
    let reader = std::io::BufReader::new(stderr);
    let duration_secs = end_time - start_time;
    let mut final_stderr = String::new();

    for line in reader.lines() {
        if let Ok(line) = line {
            final_stderr.push_str(&line);
            final_stderr.push('\n');
            if let Some(secs) = parse_ffmpeg_progress_seconds(&line) {
                let progress = 70.0 + (secs / duration_secs * 30.0).clamp(0.0, 29.0);
                send_progress(&on_event, &clip_id, progress, "exporting", None, None);
            }
        }
    }

    let status = child
        .wait()
        .map_err(|e| format!("FFmpeg wait failed: {}", e))?;

    if !status.success() {
        cleanup_export_temp_files(&[&segment_path, &filtered_path, &concat_path]);
        let error = if final_stderr.trim().is_empty() {
            "Final encode failed".to_string()
        } else {
            format!("Final encode failed. FFmpeg said: {}", final_stderr.trim())
        };
        send_progress(&on_event, &clip_id, 0.0, "error", Some(error.clone()), None);
        return Err(error);
    }

    // Cleanup temp files
    cleanup_export_temp_files(&[&segment_path, &filtered_path, &concat_path]);

    send_progress(
        &on_event,
        &clip_id,
        100.0,
        "done",
        None,
        Some(final_output_path_string),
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

fn parse_ffmpeg_progress_seconds(line: &str) -> Option<f64> {
    if let Some(value) = line.strip_prefix("out_time=") {
        return parse_ffmpeg_time(value.trim());
    }

    if let Some(value) = line.strip_prefix("out_time_ms=") {
        let micros: f64 = value.trim().parse().ok()?;
        return Some(micros / 1_000_000.0);
    }

    None
}

fn calculate_telegram_bitrates(duration_secs: f64) -> Result<(u32, u32), String> {
    if duration_secs <= 0.0 {
        return Err("Cannot calculate Telegram bitrate for zero duration clip".to_string());
    }

    let total_kbps =
        ((TELEGRAM_EXPORT_TARGET_BYTES as f64 * 8.0) / duration_secs / 1000.0).floor() as i64;
    let audio_kbps: i64 = if duration_secs > 600.0 { 64 } else { 96 };
    let container_margin_kbps: i64 = 24;
    let video_kbps = total_kbps - audio_kbps - container_margin_kbps;

    if video_kbps < 120 {
        return Err(
            "This clip is too long to fit under 50 MB with usable video quality. Split it into shorter clips or reduce the duration.".to_string(),
        );
    }

    Ok((video_kbps as u32, audio_kbps as u32))
}

fn logo_filter(output_label: &str, is_watan_logo: bool, logo_path: &str) -> String {
    if is_watan_logo {
        return format!(
            "[1:v]scale=w=219:h=122:force_original_aspect_ratio=decrease[logo];[0:v][logo]overlay=x=main_w*1634/1920:y=main_h*882/1080[{}]",
            output_label
        );
    }

    format!(
        "[0:v][1:v]overlay={}:{}[{}]",
        logo_x_default(logo_path),
        logo_y_default(logo_path),
        output_label
    )
}

fn resolve_logo_path(app: &AppHandle, logo_path: &str, logo_preset: &str) -> String {
    if logo_preset == "watan" {
        if let Ok(exe_path) = std::env::current_exe() {
            if let Some(exe_dir) = exe_path.parent() {
                let beside_exe = exe_dir.join("logo.png");
                if beside_exe.exists() {
                    return beside_exe.to_string_lossy().to_string();
                }
            }
        }

        if let Ok(resource_dir) = app.path().resource_dir() {
            let bundled_logo = resource_dir.join("logo.png");
            if bundled_logo.exists() {
                return bundled_logo.to_string_lossy().to_string();
            }
        }
    }

    logo_path.to_string()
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
    #[serde(default)]
    logo_preset: String,
    text_enabled: bool,
    text: String,
    font_size: u32,
    font_color: String,
    intro_path: String,
    outro_path: String,
    export_profile: Option<String>,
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
            clip.logo_preset,
            clip.text_enabled,
            clip.text,
            clip.font_size,
            clip.font_color,
            clip.intro_path,
            clip.outro_path,
            clip.export_profile.unwrap_or_else(|| "original".to_string()),
            hw_accel.clone(),
            on_event.clone(),
        )
        .await;

        if let Err(e) = result {
            send_progress(&on_event, &clip.clip_id, 0.0, "error", Some(e), None);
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
    let json =
        std::fs::read_to_string(&path).map_err(|e| format!("Failed to load project: {}", e))?;
    let mut data: ProjectData =
        serde_json::from_str(&json).map_err(|e| format!("Failed to parse project: {}", e))?;
    // Backward compatibility: migrate old single-video format to multi-video
    if data.source_videos.is_empty() {
        if let Some(video) = data.source_video.clone() {
            data.source_videos.push(SourceVideo {
                video,
                clips: data.clips.clone(),
            });
        }
    }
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

fn mask_token(token: &str) -> String {
    if token.len() <= 8 {
        return "****".to_string();
    }
    let prefix = &token[..4];
    let suffix = &token[token.len() - 4..];
    format!("{}...{}", prefix, suffix)
}

const TELEGRAM_UPLOAD_LIMIT: u64 = 50 * 1024 * 1024;

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct TelegramSettings {
    pub enabled: bool,
    pub bot_token: String,
    pub chat_id: String,
    pub caption_template: String,
    pub silent: bool,
    pub protect_content: bool,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct TelegramQueueItem {
    pub id: String,
    #[serde(default)]
    pub clip_id: String,
    pub clip_name: String,
    #[serde(default)]
    pub source_name: String,
    #[serde(default)]
    pub source_path: String,
    pub file_path: String,
    pub file_size: u64,
    #[serde(default)]
    pub duration: f64,
    pub scheduled_time: String,
    pub caption: String,
    pub status: String,
    pub error: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct TelegramStoragePaths {
    pub settings_path: String,
    pub queue_path: String,
}

#[tauri::command]
async fn get_telegram_storage_paths(app: AppHandle) -> Result<TelegramStoragePaths, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to get app data dir: {}", e))?;
    std::fs::create_dir_all(&dir).map_err(|e| format!("Failed to create app data dir: {}", e))?;

    Ok(TelegramStoragePaths {
        settings_path: dir
            .join("telegram_settings.json")
            .to_string_lossy()
            .to_string(),
        queue_path: dir
            .join("telegram_queue.json")
            .to_string_lossy()
            .to_string(),
    })
}

#[tauri::command]
async fn validate_telegram_bot(token: String, chat_id: String) -> Result<String, String> {
    log::info!("Validating Telegram bot token={}", mask_token(&token));

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(15))
        .build()
        .map_err(|e| format!("Failed to create HTTP client: {}", e))?;

    let get_me_url = format!("https://api.telegram.org/bot{}/getMe", token);
    let resp = client
        .get(&get_me_url)
        .send()
        .await
        .map_err(|e| format!("Network error: {}. Check your internet connection.", e))?;

    let body: serde_json::Value = resp
        .json()
        .await
        .map_err(|_| "Invalid response from Telegram API. Check your bot token.".to_string())?;

    if !body["ok"].as_bool().unwrap_or(false) {
        let desc = body["description"].as_str().unwrap_or("Unknown error");
        return Err(format!("Telegram API error: {}", desc));
    }

    let bot_name = body["result"]["first_name"]
        .as_str()
        .unwrap_or("Unknown bot");

    // Validate chat access
    let chat_url = format!(
        "https://api.telegram.org/bot{}/getChat?chat_id={}",
        token, chat_id
    );
    let chat_resp = client
        .get(&chat_url)
        .send()
        .await
        .map_err(|e| format!("Network error while checking chat: {}", e))?;

    let chat_body: serde_json::Value = chat_resp
        .json()
        .await
        .map_err(|_| "Invalid response from Telegram API.".to_string())?;

    if !chat_body["ok"].as_bool().unwrap_or(false) {
        let desc = chat_body["description"].as_str().unwrap_or("Unknown error");
        return Err(format!("Chat access error: {}. Make sure the bot is added to the chat and has permission to post.", desc));
    }

    let chat_title = chat_body["result"]["title"]
        .as_str()
        .or_else(|| chat_body["result"]["first_name"].as_str())
        .unwrap_or("Unknown chat");

    log::info!(
        "Bot '{}' validated for chat '{}' ({})",
        bot_name,
        chat_title,
        chat_id
    );

    Ok(format!("Connected as @{} to \"{}\"", bot_name, chat_title))
}

#[tauri::command]
async fn send_telegram_video(
    token: String,
    chat_id: String,
    video_path: String,
    caption: String,
    silent: bool,
    protect_content: bool,
) -> Result<(), String> {
    log::info!(
        "Sending video to chat_id={} path={} (token={})",
        chat_id,
        video_path,
        mask_token(&token)
    );

    let path = std::path::Path::new(&video_path);
    if !path.exists() {
        return Err(format!("File not found: {}", video_path));
    }

    let file_size = std::fs::metadata(&video_path)
        .map(|m| m.len())
        .map_err(|e| format!("Cannot read file: {}", e))?;

    if file_size > TELEGRAM_UPLOAD_LIMIT && file_size > 50 * 1024 * 1024 {
        return Err(format!(
            "This file is too large for Telegram Bot API upload ({} MB). \
             Maximum is 50 MB. Export a Telegram-optimized version or reduce bitrate/resolution.",
            file_size / (1024 * 1024)
        ));
    }

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(300))
        .build()
        .map_err(|e| format!("Failed to create HTTP client: {}", e))?;

    let url = format!("https://api.telegram.org/bot{}/sendVideo", token);

    let file_bytes = tokio::fs::read(&video_path)
        .await
        .map_err(|e| format!("Failed to read video file: {}", e))?;

    let file_name = path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("video.mp4");

    let part = reqwest::multipart::Part::bytes(file_bytes)
        .file_name(file_name.to_string())
        .mime_str("video/mp4")
        .map_err(|_| "Invalid MIME type".to_string())?;

    let mut form = reqwest::multipart::Form::new()
        .part("video", part)
        .text("chat_id", chat_id.clone())
        .text("caption", caption)
        .text("parse_mode", "HTML")
        .text("supports_streaming", "true");

    if silent {
        form = form.text("disable_notification", "true");
    }
    if protect_content {
        form = form.text("protect_content", "true");
    }

    let resp = client
        .post(&url)
        .multipart(form)
        .send()
        .await
        .map_err(|e| format!("Upload failed: {}", e))?;

    let body: serde_json::Value = resp
        .json()
        .await
        .map_err(|_| "Invalid response from Telegram API.".to_string())?;

    if !body["ok"].as_bool().unwrap_or(false) {
        let desc = body["description"].as_str().unwrap_or("Unknown error");
        return Err(format!("Telegram upload failed: {}", desc));
    }

    log::info!("Video sent successfully to chat_id={}", chat_id);
    Ok(())
}

#[tauri::command]
async fn get_telegram_file_size(path: String) -> Result<u64, String> {
    let metadata = std::fs::metadata(&path).map_err(|e| format!("Cannot read file: {}", e))?;
    Ok(metadata.len())
}

#[tauri::command]
async fn save_telegram_settings(path: String, settings: TelegramSettings) -> Result<(), String> {
    let json = serde_json::to_string_pretty(&settings).map_err(|e| e.to_string())?;
    std::fs::write(&path, &json).map_err(|e| format!("Failed to save settings: {}", e))?;
    log::info!("Telegram settings saved");
    Ok(())
}

#[tauri::command]
async fn load_telegram_settings(path: String) -> Result<TelegramSettings, String> {
    let json = std::fs::read_to_string(&path)
        .map_err(|e| format!("Failed to load Telegram settings: {}", e))?;
    let settings: TelegramSettings =
        serde_json::from_str(&json).map_err(|_| "Invalid settings file".to_string())?;
    Ok(settings)
}

#[tauri::command]
async fn save_telegram_queue(path: String, queue: Vec<TelegramQueueItem>) -> Result<(), String> {
    let json = serde_json::to_string_pretty(&queue).map_err(|e| e.to_string())?;
    std::fs::write(&path, &json).map_err(|e| format!("Failed to save queue: {}", e))?;
    log::info!("Telegram queue saved ({} items)", queue.len());
    Ok(())
}

#[tauri::command]
async fn load_telegram_queue(path: String) -> Result<Vec<TelegramQueueItem>, String> {
    let json = std::fs::read_to_string(&path)
        .map_err(|e| format!("Failed to load Telegram queue: {}", e))?;
    let queue: Vec<TelegramQueueItem> =
        serde_json::from_str(&json).map_err(|_| "Invalid queue file".to_string())?;
    Ok(queue)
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
            ai_openai_transcribe,
            test_speechmatics_connection,
            start_speechmatics_batch_transcription,
            get_speechmatics_job_status,
            fetch_speechmatics_transcript,
            get_speechmatics_usage,
            export_clip,
            export_all,
            save_project,
            load_project,
            open_folder,
            validate_telegram_bot,
            send_telegram_video,
            get_telegram_file_size,
            get_telegram_storage_paths,
            save_telegram_settings,
            load_telegram_settings,
            save_telegram_queue,
            load_telegram_queue,
        ])
        .run(tauri::generate_context!())
        .expect("error while running VCutter");
}

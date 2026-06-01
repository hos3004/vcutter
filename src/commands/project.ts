import { invoke } from "@tauri-apps/api/core";
import type { ProjectData } from "../types";

export async function saveProject(path: string, data: ProjectData): Promise<void> {
  await invoke("save_project", {
    path,
    data: {
      source_video: data.sourceVideo
        ? {
            path: data.sourceVideo.path,
            duration: data.sourceVideo.duration,
            width: data.sourceVideo.width,
            height: data.sourceVideo.height,
            fps: data.sourceVideo.fps,
            codec: data.sourceVideo.codec,
            audio_codec: data.sourceVideo.audioCodec,
          }
        : null,
      clips: data.clips.map((c) => ({
        id: c.id,
        name: c.name,
        in_point: c.inPoint,
        out_point: c.outPoint,
      })),
      overlay: {
        logo_enabled: data.overlay.logoEnabled,
        logo_path: data.overlay.logoPath,
        logo_x: data.overlay.logoX,
        logo_y: data.overlay.logoY,
        text_enabled: data.overlay.textEnabled,
        text: data.overlay.text,
        font_size: data.overlay.fontSize,
        font_color: data.overlay.fontColor,
      },
      intro_path: data.introPath,
      outro_path: data.outroPath,
      output_path: data.outputPath,
    },
  });
}

export async function loadProject(path: string): Promise<ProjectData> {
  const result = await invoke<{
    source_video: {
      path: string;
      duration: number;
      width: number;
      height: number;
      fps: number;
      codec: string;
      audio_codec: string;
    } | null;
    clips: { id: string; name: string; in_point: number; out_point: number }[];
    overlay: {
      logo_enabled: boolean;
      logo_path: string;
      logo_x: number;
      logo_y: number;
      text_enabled: boolean;
      text: string;
      font_size: number;
      font_color: string;
    };
    intro_path: string;
    outro_path: string;
    output_path: string;
  }>("load_project", { path });

  return {
    sourceVideo: result.source_video
      ? {
          path: result.source_video.path,
          duration: result.source_video.duration,
          width: result.source_video.width,
          height: result.source_video.height,
          fps: result.source_video.fps,
          codec: result.source_video.codec,
          audioCodec: result.source_video.audio_codec,
        }
      : null,
    clips: result.clips.map((c) => ({
      id: c.id,
      name: c.name,
      inPoint: c.in_point,
      outPoint: c.out_point,
    })),
    overlay: {
      logoEnabled: result.overlay.logo_enabled,
      logoPath: result.overlay.logo_path,
      logoX: result.overlay.logo_x,
      logoY: result.overlay.logo_y,
      textEnabled: result.overlay.text_enabled,
      text: result.overlay.text,
      fontSize: result.overlay.font_size,
      fontColor: result.overlay.font_color,
    },
    introPath: result.intro_path,
    outroPath: result.outro_path,
    outputPath: result.output_path,
  };
}

import { invoke } from "@tauri-apps/api/core";
import type { Channel } from "@tauri-apps/api/core";

export interface ExportRequest {
  clipId: string;
  sourcePath: string;
  startTime: number;
  endTime: number;
  outputPath: string;
  logoEnabled: boolean;
  logoPath: string;
  textEnabled: boolean;
  text: string;
  fontSize: number;
  fontColor: string;
  introPath: string;
  outroPath: string;
}

export interface ExportProgress {
  clip_id: string;
  progress: number;
  status: string;
  error?: string;
  output_path?: string;
}

export async function exportClip(
  request: ExportRequest,
  hwAccel: string,
  onEvent: Channel<ExportProgress>,
): Promise<void> {
  await invoke("export_clip", {
    clipId: request.clipId,
    sourcePath: request.sourcePath,
    startTime: request.startTime,
    endTime: request.endTime,
    outputPath: request.outputPath,
    logoEnabled: request.logoEnabled,
    logoPath: request.logoPath,
    textEnabled: request.textEnabled,
    text: request.text,
    fontSize: request.fontSize,
    fontColor: request.fontColor,
    introPath: request.introPath,
    outroPath: request.outroPath,
    hwAccel,
    onEvent,
  });
}

export async function exportAll(
  clips: ExportRequest[],
  hwAccel: string,
  onEvent: Channel<ExportProgress>,
): Promise<void> {
  const rustClips = clips.map((c) => ({
    clip_id: c.clipId,
    source_path: c.sourcePath,
    start_time: c.startTime,
    end_time: c.endTime,
    output_path: c.outputPath,
    logo_enabled: c.logoEnabled,
    logo_path: c.logoPath,
    text_enabled: c.textEnabled,
    text: c.text,
    font_size: c.fontSize,
    font_color: c.fontColor,
    intro_path: c.introPath,
    outro_path: c.outroPath,
  }));

  await invoke("export_all", {
    clips: rustClips,
    hwAccel,
    onEvent,
  });
}

export async function openFolder(path: string): Promise<void> {
  await invoke("open_folder", { path });
}

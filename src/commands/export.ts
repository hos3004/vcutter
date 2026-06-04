import { invoke } from "@tauri-apps/api/core";
import type { ExportProfile } from "../types";
import type { ProgressChannel } from "./progressChannel";
import { apiJson, isTauriRuntime } from "../runtime";

export interface ExportRequest {
  clipId: string;
  sourcePath: string;
  startTime: number;
  endTime: number;
  outputPath: string;
  logoEnabled: boolean;
  logoPath: string;
  logoPreset?: string;
  textEnabled: boolean;
  text: string;
  fontSize: number;
  fontColor: string;
  introPath: string;
  outroPath: string;
  exportProfile?: ExportProfile;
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
  onEvent: ProgressChannel<ExportProgress>,
): Promise<void> {
  if (!isTauriRuntime()) {
    const response = await fetch("/api/export-clip", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ request, hwAccel }),
    });

    if (!response.ok || !response.body) {
      throw new Error((await response.text()) || "Export failed");
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let lastError = "";

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        if (!line.trim()) continue;
        const progress = JSON.parse(line) as ExportProgress;
        (onEvent as unknown as { onmessage?: (progress: ExportProgress) => void }).onmessage?.(progress);
        if (progress.status === "error") {
          lastError = progress.error || "Export failed";
        }
      }
    }

    if (lastError) throw new Error(lastError);
    return;
  }

  await invoke("export_clip", {
    clipId: request.clipId,
    sourcePath: request.sourcePath,
    startTime: request.startTime,
    endTime: request.endTime,
    outputPath: request.outputPath,
    logoEnabled: request.logoEnabled,
    logoPath: request.logoPath,
    logoPreset: request.logoPreset || "",
    textEnabled: request.textEnabled,
    text: request.text,
    fontSize: request.fontSize,
    fontColor: request.fontColor,
    introPath: request.introPath,
    outroPath: request.outroPath,
    exportProfile: request.exportProfile || "original",
    hwAccel,
    onEvent,
  });
}

export async function exportAll(
  clips: ExportRequest[],
  hwAccel: string,
  onEvent: ProgressChannel<ExportProgress>,
): Promise<void> {
  if (!isTauriRuntime()) {
    for (const clip of clips) {
      try {
        await exportClip(clip, hwAccel, onEvent);
      } catch {
        // exportClip already emits the per-clip error event from the server.
      }
    }
    return;
  }

  const rustClips = clips.map((c) => ({
    clip_id: c.clipId,
    source_path: c.sourcePath,
    start_time: c.startTime,
    end_time: c.endTime,
    output_path: c.outputPath,
    logo_enabled: c.logoEnabled,
    logo_path: c.logoPath,
    logo_preset: c.logoPreset || "",
    text_enabled: c.textEnabled,
    text: c.text,
    font_size: c.fontSize,
    font_color: c.fontColor,
    intro_path: c.introPath,
    outro_path: c.outroPath,
    export_profile: c.exportProfile || "original",
  }));

  await invoke("export_all", {
    clips: rustClips,
    hwAccel,
    onEvent,
  });
}

export async function openFolder(path: string): Promise<void> {
  if (!isTauriRuntime()) {
    await apiJson("/api/open-folder", {
      method: "POST",
      body: JSON.stringify({ path }),
    });
    return;
  }

  await invoke("open_folder", { path });
}

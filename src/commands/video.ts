import { invoke } from "@tauri-apps/api/core";
import type { VideoInfo } from "../types";
import { apiJson, isTauriRuntime } from "../runtime";

export async function probeVideo(path: string): Promise<VideoInfo> {
  if (!isTauriRuntime()) {
    return await apiJson<VideoInfo>("/api/probe-video", {
      method: "POST",
      body: JSON.stringify({ path }),
    });
  }

  const result = await invoke<{
    path: string;
    duration: number;
    width: number;
    height: number;
    fps: number;
    codec: string;
    audio_codec: string;
  }>("probe_video", { path });
  return {
    path: result.path,
    duration: result.duration,
    width: result.width,
    height: result.height,
    fps: result.fps,
    codec: result.codec,
    audioCodec: result.audio_codec,
  };
}

export async function getHwAccel(): Promise<string> {
  if (!isTauriRuntime()) {
    const result = await apiJson<{ available: string }>("/api/hw-accel");
    return result.available;
  }

  const result = await invoke<{ available: string }>("get_hw_accel");
  return result.available;
}

export async function importVideoFile(file: File): Promise<VideoInfo> {
  const response = await fetch(`/api/videos/import?filename=${encodeURIComponent(file.name)}`, {
    method: "POST",
    headers: { "content-type": "application/octet-stream" },
    body: file,
  });

  if (!response.ok) {
    throw new Error((await response.text()) || "Failed to import video");
  }

  return (await response.json()) as VideoInfo;
}

export async function importAssetFile(file: File): Promise<string> {
  const response = await fetch(`/api/files/import?filename=${encodeURIComponent(file.name)}`, {
    method: "POST",
    headers: { "content-type": "application/octet-stream" },
    body: file,
  });

  if (!response.ok) {
    throw new Error((await response.text()) || "Failed to import file");
  }

  const result = (await response.json()) as { path: string };
  return result.path;
}

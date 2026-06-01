import { invoke } from "@tauri-apps/api/core";
import type { VideoInfo } from "../types";

export async function probeVideo(path: string): Promise<VideoInfo> {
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
  const result = await invoke<{ available: string }>("get_hw_accel");
  return result.available;
}

import { invoke } from "@tauri-apps/api/core";
import type { ProjectData, VideoInfo, Clip } from "../types";
import { apiJson, isTauriRuntime } from "../runtime";

function clipToRust(c: Clip) {
  return {
    id: c.id,
    name: c.name,
    in_point: c.inPoint,
    out_point: c.outPoint,
    publish_enabled: c.publishEnabled,
    caption: c.caption,
    scheduled_at: c.scheduledAt,
    export_status: c.exportStatus,
    exported_file_path: c.exportedFilePath,
    telegram_queue_item_id: c.telegramQueueItemId,
  };
}

function clipFromRust(c: {
  id: string;
  name: string;
  in_point: number;
  out_point: number;
  publish_enabled: boolean;
  caption: string;
  scheduled_at: string;
  export_status: string;
  exported_file_path: string;
  telegram_queue_item_id: string;
}): Clip {
  return {
    id: c.id,
    name: c.name,
    inPoint: c.in_point,
    outPoint: c.out_point,
    publishEnabled: c.publish_enabled,
    caption: c.caption,
    scheduledAt: c.scheduled_at,
    exportStatus: c.export_status as Clip["exportStatus"],
    exportedFilePath: c.exported_file_path,
    telegramQueueItemId: c.telegram_queue_item_id,
  };
}

function videoToRust(v: VideoInfo) {
  return {
    path: v.path,
    duration: v.duration,
    width: v.width,
    height: v.height,
    fps: v.fps,
    codec: v.codec,
    audio_codec: v.audioCodec,
  };
}

function videoFromRust(v: {
  path: string;
  duration: number;
  width: number;
  height: number;
  fps: number;
  codec: string;
  audio_codec: string;
}): VideoInfo {
  return {
    path: v.path,
    duration: v.duration,
    width: v.width,
    height: v.height,
    fps: v.fps,
    codec: v.codec,
    audioCodec: v.audio_codec,
  };
}

export async function saveProject(path: string, data: ProjectData): Promise<void> {
  if (!isTauriRuntime()) {
    await apiJson("/api/project/save", {
      method: "POST",
      body: JSON.stringify({ path, data }),
    });
    return;
  }

  await invoke("save_project", {
    path,
    data: {
      source_video: null,
      clips: [],
      source_videos: data.sourceVideos.map((sv) => ({
        video: videoToRust(sv.video),
        clips: sv.clips.map(clipToRust),
      })),
      overlay: {
        logo_enabled: data.overlay.logoEnabled,
        logo_path: data.overlay.logoPath,
        logo_preset: data.overlay.logoPreset || "",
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
  if (!isTauriRuntime()) {
    return await apiJson<ProjectData>("/api/project/load", {
      method: "POST",
      body: JSON.stringify({ path }),
    });
  }

  type RustProjectData = {
    source_video: {
      path: string;
      duration: number;
      width: number;
      height: number;
      fps: number;
      codec: string;
      audio_codec: string;
    } | null;
    clips: {
      id: string;
      name: string;
      in_point: number;
      out_point: number;
      publish_enabled: boolean;
      caption: string;
      scheduled_at: string;
      export_status: string;
      exported_file_path: string;
      telegram_queue_item_id: string;
    }[];
    source_videos: {
      video: {
        path: string;
        duration: number;
        width: number;
        height: number;
        fps: number;
        codec: string;
        audio_codec: string;
      };
      clips: {
        id: string;
        name: string;
        in_point: number;
        out_point: number;
        publish_enabled: boolean;
        caption: string;
        scheduled_at: string;
        export_status: string;
        exported_file_path: string;
        telegram_queue_item_id: string;
      }[];
    }[];
    overlay: {
      logo_enabled: boolean;
      logo_path: string;
      logo_preset?: string;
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
  };

  const result = await invoke<RustProjectData>("load_project", { path });

  return {
    sourceVideo: null,
    clips: [],
    sourceVideos: result.source_videos.map((sv) => ({
      video: videoFromRust(sv.video),
      clips: sv.clips.map(clipFromRust),
    })),
    overlay: {
      logoEnabled: result.overlay.logo_enabled,
      logoPath: result.overlay.logo_path,
      logoPreset: result.overlay.logo_preset === "watan" ? "watan" : "",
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

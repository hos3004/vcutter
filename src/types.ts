export interface Clip {
  id: string;
  name: string;
  inPoint: number;
  outPoint: number;
}

export interface VideoInfo {
  path: string;
  duration: number;
  width: number;
  height: number;
  fps: number;
  codec: string;
  audioCodec: string;
}

export interface OverlaySettings {
  logoEnabled: boolean;
  logoPath: string;
  logoX: number;
  logoY: number;
  textEnabled: boolean;
  text: string;
  fontSize: number;
  fontColor: string;
}

export interface ProjectData {
  sourceVideo: VideoInfo | null;
  clips: Clip[];
  overlay: OverlaySettings;
  introPath: string;
  outroPath: string;
  outputPath: string;
}

export interface TelegramSettings {
  enabled: boolean;
  botToken: string;
  chatId: string;
  captionTemplate: string;
  silent: boolean;
  protectContent: boolean;
}

export interface TelegramQueueItem {
  id: string;
  clipName: string;
  filePath: string;
  fileSize: number;
  scheduledTime: string;
  caption: string;
  status: "pending" | "waiting" | "uploading" | "published" | "failed" | "missed" | "blocked_too_large" | "skipped";
  error?: string;
  createdAt: string;
}

export type View = "welcome" | "editor" | "export" | "telegram";

export interface ExportStatus {
  clipId: string;
  status: "queued" | "exporting" | "done" | "error";
  progress: number;
  error?: string;
  outputPath?: string;
}

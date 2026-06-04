export interface Clip {
  id: string;
  name: string;
  inPoint: number;
  outPoint: number;
  publishEnabled: boolean;
  caption: string;
  scheduledAt: string;
  exportStatus: "none" | "pending" | "exporting" | "done" | "error";
  exportedFilePath: string;
  telegramQueueItemId: string;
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

export interface SourceVideo {
  video: VideoInfo;
  clips: Clip[];
}

export interface OverlaySettings {
  logoEnabled: boolean;
  logoPath: string;
  logoPreset?: "watan" | "";
  logoX: number;
  logoY: number;
  textEnabled: boolean;
  text: string;
  fontSize: number;
  fontColor: string;
}

export interface ProjectData {
  sourceVideo?: VideoInfo | null;
  clips?: Clip[];
  sourceVideos: SourceVideo[];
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
  clipId?: string;
  clipName: string;
  sourceName?: string;
  sourcePath?: string;
  filePath: string;
  fileSize: number;
  duration?: number;
  scheduledTime: string;
  caption: string;
  status: "pending" | "waiting" | "uploading" | "published" | "failed" | "missed" | "blocked_too_large" | "skipped";
  error?: string;
  createdAt: string;
}

export type View = "welcome" | "editor" | "export" | "telegram";

export type ExportProfile = "original" | "medium" | "compressed" | "telegram";

export interface ExportStatus {
  clipId: string;
  status: "queued" | "exporting" | "done" | "error";
  progress: number;
  error?: string;
  outputPath?: string;
}

export interface BatchState {
  isRunning: boolean;
  currentSourceIndex: number;
  currentClipIndex: number;
  totalClips: number;
  completedClips: number;
  statuses: Record<string, ExportStatus>;
  interrupted: boolean;
}

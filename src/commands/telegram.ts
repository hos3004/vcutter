import { invoke } from "@tauri-apps/api/core";
import type { TelegramSettings, TelegramQueueItem } from "../types";

export async function getTelegramStoragePaths(): Promise<{ settingsPath: string; queuePath: string }> {
  const result = await invoke<{ settings_path: string; queue_path: string }>("get_telegram_storage_paths");
  return {
    settingsPath: result.settings_path,
    queuePath: result.queue_path,
  };
}

export async function validateTelegramBot(token: string, chatId: string): Promise<string> {
  return await invoke<string>("validate_telegram_bot", { token, chatId });
}

export async function sendTelegramVideo(
  token: string,
  chatId: string,
  videoPath: string,
  caption: string,
  silent: boolean,
  protectContent: boolean,
): Promise<void> {
  await invoke("send_telegram_video", {
    token,
    chatId,
    videoPath,
    caption,
    silent,
    protectContent,
  });
}

export async function getTelegramFileSize(path: string): Promise<number> {
  return await invoke<number>("get_telegram_file_size", { path });
}

export async function saveTelegramSettings(path: string, settings: TelegramSettings): Promise<void> {
  const rustSettings = {
    enabled: settings.enabled,
    bot_token: settings.botToken,
    chat_id: settings.chatId,
    caption_template: settings.captionTemplate,
    silent: settings.silent,
    protect_content: settings.protectContent,
  };
  await invoke("save_telegram_settings", { path, settings: rustSettings });
}

export async function loadTelegramSettings(path: string): Promise<TelegramSettings> {
  const result = await invoke<{
    enabled: boolean;
    bot_token: string;
    chat_id: string;
    caption_template: string;
    silent: boolean;
    protect_content: boolean;
  }>("load_telegram_settings", { path });
  return {
    enabled: result.enabled,
    botToken: result.bot_token,
    chatId: result.chat_id,
    captionTemplate: result.caption_template,
    silent: result.silent,
    protectContent: result.protect_content,
  };
}

export async function saveTelegramQueue(path: string, queue: TelegramQueueItem[]): Promise<void> {
  const rustQueue = queue.map((item) => ({
    id: item.id,
    clip_id: item.clipId || "",
    clip_name: item.clipName,
    source_name: item.sourceName || "",
    source_path: item.sourcePath || "",
    file_path: item.filePath,
    file_size: item.fileSize,
    duration: item.duration || 0,
    scheduled_time: item.scheduledTime,
    caption: item.caption,
    status: item.status,
    error: item.error || null,
    created_at: item.createdAt,
  }));
  await invoke("save_telegram_queue", { path, queue: rustQueue });
}

export async function loadTelegramQueue(path: string): Promise<TelegramQueueItem[]> {
  const result = await invoke<Array<{
    id: string;
    clip_id?: string;
    clip_name: string;
    source_name?: string;
    source_path?: string;
    file_path: string;
    file_size: number;
    duration?: number;
    scheduled_time: string;
    caption: string;
    status: string;
    error: string | null;
    created_at: string;
  }>>("load_telegram_queue", { path });
  return result.map((item) => ({
    id: item.id,
    clipId: item.clip_id || undefined,
    clipName: item.clip_name,
    sourceName: item.source_name || undefined,
    sourcePath: item.source_path || undefined,
    filePath: item.file_path,
    fileSize: item.file_size,
    duration: item.duration || undefined,
    scheduledTime: item.scheduled_time,
    caption: item.caption,
    status: item.status as TelegramQueueItem["status"],
    error: item.error || undefined,
    createdAt: item.created_at,
  }));
}

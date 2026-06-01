import { createContext, useContext, useState, useCallback, useRef, useEffect } from "react";
import type { ReactNode } from "react";
import type { TelegramSettings, TelegramQueueItem } from "../types";
import {
  getTelegramStoragePaths,
  getTelegramFileSize,
  loadTelegramSettings as loadTgSettings,
  saveTelegramSettings as saveTgSettings,
  loadTelegramQueue as loadTgQueue,
  saveTelegramQueue as saveTgQueue,
  sendTelegramVideo,
  validateTelegramBot,
} from "../commands/telegram";

const TELEGRAM_QUEUE_LIMIT = 50 * 1024 * 1024;

type QueueInput = {
  clipName: string;
  filePath: string;
  fileSize?: number;
  caption?: string;
  scheduledTime?: string;
  clipId?: string;
  sourceName?: string;
  sourcePath?: string;
  duration?: number;
};

function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function formatDuration(seconds?: number): string {
  if (!seconds || !isFinite(seconds) || seconds < 0) return "";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  return h > 0
    ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
    : `${m}:${String(s).padStart(2, "0")}`;
}

function renderCaption(template: string, values: QueueInput): string {
  const date = values.scheduledTime ? new Date(values.scheduledTime) : new Date();
  const fileName = values.filePath.split(/[\\/]/).pop() || "";
  return template
    .replaceAll("{clipName}", values.clipName)
    .replaceAll("{date}", date.toLocaleDateString())
    .replaceAll("{time}", date.toLocaleTimeString())
    .replaceAll("{duration}", formatDuration(values.duration))
    .replaceAll("{fileName}", fileName)
    .replaceAll("{sourceName}", values.sourceName || "");
}

function isDuplicateQueueItem(existing: TelegramQueueItem, incoming: TelegramQueueItem): boolean {
  if (existing.status === "skipped") return false;
  if (existing.clipId && incoming.clipId) {
    return (
      existing.clipId === incoming.clipId &&
      existing.sourcePath === incoming.sourcePath &&
      existing.scheduledTime === incoming.scheduledTime
    );
  }
  return existing.filePath === incoming.filePath && existing.scheduledTime === incoming.scheduledTime;
}

function markMissedItems(items: TelegramQueueItem[]) {
  const now = new Date().toISOString();
  const missedIds = new Set(
    items
      .filter((item) =>
        (item.status === "pending" || item.status === "waiting") &&
        item.scheduledTime &&
        item.scheduledTime <= now,
      )
      .map((item) => item.id),
  );

  return {
    queue: items.map((item) =>
      missedIds.has(item.id) ? { ...item, status: "missed" as const } : item,
    ),
    missed: items
      .filter((item) => missedIds.has(item.id))
      .map((item) => ({ ...item, status: "missed" as const })),
    changed: missedIds.size > 0,
  };
}

interface TelegramContextValue {
  settings: TelegramSettings;
  queue: TelegramQueueItem[];
  settingsPath: string;
  queuePath: string;
  setSettings: (s: TelegramSettings) => void;
  addToQueue: (items: QueueInput[]) => Promise<TelegramQueueItem[]>;
  removeFromQueue: (id: string) => void;
  updateQueueItem: (id: string, updates: Partial<TelegramQueueItem>) => void;
  publishNow: (id: string) => Promise<void>;
  retryItem: (id: string) => Promise<void>;
  skipItem: (id: string) => void;
  rescheduleItem: (id: string, newTime: string) => void;
  testConnection: () => Promise<string>;
  saveSettings: () => Promise<void>;
  loadSettings: () => Promise<void>;
  saveQueue: () => Promise<void>;
  loadQueue: () => Promise<void>;
  missedItems: TelegramQueueItem[];
  dismissMissed: (id: string) => void;
  publishMissed: (id: string) => Promise<void>;
}

const defaultSettings: TelegramSettings = {
  enabled: false,
  botToken: "",
  chatId: "",
  captionTemplate: "{clipName}",
  silent: false,
  protectContent: false,
};

const TelegramContext = createContext<TelegramContextValue | null>(null);

export function TelegramProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<TelegramSettings>(defaultSettings);
  const [queue, setQueue] = useState<TelegramQueueItem[]>([]);
  const [settingsPath, setSettingsPath] = useState("");
  const [queuePath, setQueuePath] = useState("");
  const schedulerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const publishingRef = useRef(false);
  const queueLoadedRef = useRef(false);
  const missedRef = useRef<TelegramQueueItem[]>([]);
  const [missedItems, setMissedItems] = useState<TelegramQueueItem[]>([]);

  useEffect(() => {
    let cancelled = false;

    async function initTelegramStorage() {
      try {
        const paths = await getTelegramStoragePaths();
        if (cancelled) return;
        setSettingsPath(paths.settingsPath);
        setQueuePath(paths.queuePath);

        try {
          const loadedSettings = await loadTgSettings(paths.settingsPath);
          if (!cancelled) setSettings(loadedSettings);
        } catch {
          // Settings file does not exist yet.
        }

        try {
          const loadedQueue = await loadTgQueue(paths.queuePath);
          const missed = markMissedItems(loadedQueue);
          if (!cancelled) {
            setQueue(missed.queue);
            missedRef.current = missed.missed;
            setMissedItems(missed.missed);
            queueLoadedRef.current = true;
          }
          if (missed.changed) {
            await saveTgQueue(paths.queuePath, missed.queue);
          }
        } catch {
          if (!cancelled) queueLoadedRef.current = true;
        }
      } catch {
        if (!cancelled) queueLoadedRef.current = true;
      }
    }

    initTelegramStorage();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!queuePath || !queueLoadedRef.current) return;
    saveTgQueue(queuePath, queue).catch(() => {});
  }, [queuePath, queue]);

  const loadSettings = useCallback(async () => {
    if (!settingsPath) return;
    try {
      const s = await loadTgSettings(settingsPath);
      setSettings(s);
    } catch {
      // Settings file does not exist yet.
    }
  }, [settingsPath]);

  const saveSettings = useCallback(async () => {
    if (!settingsPath) return;
    await saveTgSettings(settingsPath, settings);
  }, [settingsPath, settings]);

  const loadQueue = useCallback(async () => {
    if (!queuePath) return;
    try {
      const q = await loadTgQueue(queuePath);
      const missed = markMissedItems(q);
      setQueue(missed.queue);
      missedRef.current = missed.missed;
      setMissedItems(missed.missed);
    } catch {
      // Queue file does not exist yet.
    }
  }, [queuePath]);

  const saveQueue = useCallback(async () => {
    if (!queuePath) return;
    await saveTgQueue(queuePath, queue);
  }, [queuePath, queue]);

  const dismissMissed = useCallback((id: string) => {
    setMissedItems((prev) => prev.filter((m) => m.id !== id));
    missedRef.current = missedRef.current.filter((m) => m.id !== id);
  }, []);

  const addToQueue = useCallback(
    async (items: QueueInput[]) => {
      const now = new Date().toISOString();
      const newItems = await Promise.all(
        items.map(async (item): Promise<TelegramQueueItem> => {
          let fileSize = item.fileSize ?? 0;
          if (!fileSize) {
            try {
              fileSize = await getTelegramFileSize(item.filePath);
            } catch {
              fileSize = 0;
            }
          }

          const scheduledTime = item.scheduledTime || now;
          const captionTemplate = item.caption && item.caption.trim()
            ? item.caption
            : settings.captionTemplate;
          const isTooLarge = fileSize > TELEGRAM_QUEUE_LIMIT;

          return {
            id: generateId(),
            clipId: item.clipId,
            clipName: item.clipName,
            sourceName: item.sourceName,
            sourcePath: item.sourcePath,
            filePath: item.filePath,
            fileSize,
            duration: item.duration,
            scheduledTime,
            caption: renderCaption(captionTemplate, { ...item, scheduledTime }),
            status: isTooLarge ? "blocked_too_large" : "pending",
            error: isTooLarge ? "File exceeds 50 MB Telegram Bot API upload limit" : undefined,
            createdAt: now,
          };
        }),
      );

      let addedItems: TelegramQueueItem[] = [];
      setQueue((prev) => {
        addedItems = newItems.filter(
          (item) => !prev.some((existing) => isDuplicateQueueItem(existing, item)),
        );
        return addedItems.length > 0 ? [...prev, ...addedItems] : prev;
      });
      missedRef.current = [];
      setMissedItems([]);
      return addedItems;
    },
    [settings.captionTemplate],
  );

  const removeFromQueue = useCallback((id: string) => {
    setQueue((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const updateQueueItem = useCallback((id: string, updates: Partial<TelegramQueueItem>) => {
    setQueue((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...updates } : item)),
    );
  }, []);

  const publishNow = useCallback(async (id: string) => {
    const item = queue.find((q) => q.id === id);
    if (!item) return;
    if (item.fileSize > TELEGRAM_QUEUE_LIMIT) {
      setQueue((prev) =>
        prev.map((q) =>
          q.id === id
            ? { ...q, status: "blocked_too_large" as const, error: "File exceeds 50 MB Telegram limit" }
            : q,
        ),
      );
      return;
    }
    if (!settings.botToken || !settings.chatId) return;

    setQueue((prev) =>
      prev.map((q) => (q.id === id ? { ...q, status: "uploading" as const, error: undefined } : q)),
    );

    try {
      await sendTelegramVideo(
        settings.botToken,
        settings.chatId,
        item.filePath,
        item.caption,
        settings.silent,
        settings.protectContent,
      );
      setQueue((prev) =>
        prev.map((q) => (q.id === id ? { ...q, status: "published" as const } : q)),
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setQueue((prev) =>
        prev.map((q) =>
          q.id === id ? { ...q, status: "failed" as const, error: msg } : q,
        ),
      );
    }
  }, [queue, settings]);

  const retryItem = useCallback(async (id: string) => {
    const item = queue.find((q) => q.id === id);
    if (!item) return;
    if (item.fileSize > TELEGRAM_QUEUE_LIMIT) {
      setQueue((prev) =>
        prev.map((q) =>
          q.id === id
            ? { ...q, status: "blocked_too_large" as const, error: "File exceeds 50 MB Telegram limit" }
            : q,
        ),
      );
      return;
    }
    await publishNow(id);
  }, [queue, publishNow]);

  const skipItem = useCallback((id: string) => {
    setQueue((prev) =>
      prev.map((item) => (item.id === id ? { ...item, status: "skipped" as const } : item)),
    );
  }, []);

  const rescheduleItem = useCallback((id: string, newTime: string) => {
    setQueue((prev) =>
      prev.map((item) =>
        item.id === id
          ? { ...item, scheduledTime: newTime, status: "pending" as const, error: undefined }
          : item,
      ),
    );
  }, []);

  const publishMissed = useCallback(async (id: string) => {
    await publishNow(id);
    dismissMissed(id);
  }, [publishNow, dismissMissed]);

  const testConnection = useCallback(async () => {
    return await validateTelegramBot(settings.botToken, settings.chatId);
  }, [settings.botToken, settings.chatId]);

  useEffect(() => {
    schedulerRef.current = setInterval(async () => {
      if (publishingRef.current || !settings.enabled) return;
      const now = new Date().toISOString();
      const dueItems = queue.filter(
        (item) => item.status === "pending" && item.scheduledTime <= now,
      );
      if (dueItems.length === 0) return;

      publishingRef.current = true;
      for (const item of dueItems) {
        if (!settings.botToken || !settings.chatId) continue;

        if (item.fileSize > TELEGRAM_QUEUE_LIMIT) {
          setQueue((prev) =>
            prev.map((q) =>
              q.id === item.id
                ? { ...q, status: "blocked_too_large" as const, error: "File exceeds 50 MB Telegram limit" }
                : q,
            ),
          );
          continue;
        }

        setQueue((prev) =>
          prev.map((q) =>
            q.id === item.id ? { ...q, status: "uploading" as const, error: undefined } : q,
          ),
        );

        try {
          await sendTelegramVideo(
            settings.botToken,
            settings.chatId,
            item.filePath,
            item.caption,
            settings.silent,
            settings.protectContent,
          );
          setQueue((prev) =>
            prev.map((q) =>
              q.id === item.id ? { ...q, status: "published" as const } : q,
            ),
          );
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          setQueue((prev) =>
            prev.map((q) =>
              q.id === item.id ? { ...q, status: "failed" as const, error: msg } : q,
            ),
          );
        }
      }
      publishingRef.current = false;
    }, 30000);

    return () => {
      if (schedulerRef.current) clearInterval(schedulerRef.current);
    };
  }, [queue, settings]);

  return (
    <TelegramContext.Provider
      value={{
        settings,
        queue,
        settingsPath,
        queuePath,
        setSettings,
        addToQueue,
        removeFromQueue,
        updateQueueItem,
        publishNow,
        retryItem,
        skipItem,
        rescheduleItem,
        testConnection,
        saveSettings,
        loadSettings,
        saveQueue,
        loadQueue,
        missedItems,
        dismissMissed,
        publishMissed,
      }}
    >
      {children}
    </TelegramContext.Provider>
  );
}

export function useTelegram(): TelegramContextValue {
  const ctx = useContext(TelegramContext);
  if (!ctx) throw new Error("useTelegram must be used within TelegramProvider");
  return ctx;
}

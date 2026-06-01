import { createContext, useContext, useState, useCallback, useRef, useEffect } from "react";
import type { ReactNode } from "react";
import type { TelegramSettings, TelegramQueueItem } from "../types";
import {
  loadTelegramSettings as loadTgSettings,
  saveTelegramSettings as saveTgSettings,
  loadTelegramQueue as loadTgQueue,
  saveTelegramQueue as saveTgQueue,
  sendTelegramVideo,
  validateTelegramBot,
} from "../commands/telegram";

const TELEGRAM_QUEUE_LIMIT = 50 * 1024 * 1024;

function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

interface TelegramContextValue {
  settings: TelegramSettings;
  queue: TelegramQueueItem[];
  settingsPath: string;
  queuePath: string;
  setSettings: (s: TelegramSettings) => void;
  addToQueue: (items: Array<{ clipName: string; filePath: string; fileSize: number }>) => void;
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
  const [settingsPath] = useState("");
  const [queuePath] = useState("");
  const schedulerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const publishingRef = useRef(false);
  const missedRef = useRef<TelegramQueueItem[]>([]);
  const [missedItems, setMissedItems] = useState<TelegramQueueItem[]>([]);

  useEffect(() => {
    if (settingsPath) {
      loadSettings();
    }
    if (queuePath) {
      loadQueue().then(() => detectMissed());
    }
  }, [settingsPath, queuePath]);

  const loadSettings = useCallback(async () => {
    if (!settingsPath) return;
    try {
      const s = await loadTgSettings(settingsPath);
      setSettings(s);
    } catch {
      // Settings file doesn't exist yet - use defaults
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
      setQueue(q);
    } catch {
      // Queue file doesn't exist yet
    }
  }, [queuePath]);

  const saveQueue = useCallback(async () => {
    if (!queuePath) return;
    await saveTgQueue(queuePath, queue);
  }, [queuePath, queue]);

  const detectMissed = useCallback(() => {
    const now = new Date().toISOString();
    const missed = queue.filter(
      (item) =>
        (item.status === "pending" || item.status === "waiting") &&
        item.scheduledTime <= now,
    );
    if (missed.length > 0) {
      const updated = queue.map((item) =>
        missed.some((m) => m.id === item.id)
          ? { ...item, status: "missed" as const }
          : item,
      );
      setQueue(updated);
      missedRef.current = missed;
      setMissedItems(missed);
    }
  }, [queue]);

  const dismissMissed = useCallback((id: string) => {
    setMissedItems((prev) => prev.filter((m) => m.id !== id));
    missedRef.current = missedRef.current.filter((m) => m.id !== id);
  }, []);

  const addToQueue = useCallback(
    (items: Array<{ clipName: string; filePath: string; fileSize: number }>) => {
      const now = new Date().toISOString();
      const newItems: TelegramQueueItem[] = items.map((item) => {
        const isTooLarge = item.fileSize > TELEGRAM_QUEUE_LIMIT;
        return {
          id: generateId(),
          clipName: item.clipName,
          filePath: item.filePath,
          fileSize: item.fileSize,
          scheduledTime: now,
          caption: settings.captionTemplate
            .replace("{clipName}", item.clipName)
            .replace("{date}", new Date().toLocaleDateString())
            .replace("{time}", new Date().toLocaleTimeString())
            .replace("{duration}", "")
            .replace("{fileName}", item.filePath.split(/[\\/]/).pop() || ""),
          status: isTooLarge ? "blocked_too_large" : "pending",
          createdAt: now,
        };
      });
      setQueue((prev) => [...prev, ...newItems]);
      missedRef.current = [];
      setMissedItems([]);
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

  // Scheduler: check every 30 seconds for due items
  useEffect(() => {
    schedulerRef.current = setInterval(async () => {
      if (publishingRef.current) return;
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

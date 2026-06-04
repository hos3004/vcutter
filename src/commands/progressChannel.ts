import { Channel } from "@tauri-apps/api/core";
import { isTauriRuntime } from "../runtime";

export interface ProgressChannel<T> {
  onmessage?: (message: T) => void;
}

export function createProgressChannel<T>(): ProgressChannel<T> {
  if (isTauriRuntime()) {
    return new Channel<T>();
  }
  return {};
}

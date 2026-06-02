import { invoke } from "@tauri-apps/api/core";

export interface OpenAITranscriptionRequest {
  apiKey: string;
  filePath: string;
  model: string;
  language: string;
  prompt: string;
}

export interface OpenAITranscriptionResult {
  providerId: string;
  model: string;
  filePath: string;
  fileName: string;
  fileSize: number;
  language: string;
  text: string;
  rawJson: string;
}

export async function transcribeWithOpenAI(
  request: OpenAITranscriptionRequest,
): Promise<OpenAITranscriptionResult> {
  return invoke<OpenAITranscriptionResult>("ai_openai_transcribe", {
    request,
  });
}

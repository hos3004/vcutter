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

export type SpeechmaticsRegion = "eu1" | "us1" | "au1";
export type SpeechmaticsOperatingPoint = "enhanced" | "standard";
export type SpeechmaticsDiarization = "speaker" | "none";

export interface SpeechmaticsProviderConfig {
  apiKey: string;
  region: SpeechmaticsRegion;
}

export interface SpeechmaticsStartRequest {
  apiKey: string;
  region: SpeechmaticsRegion;
  filePath: string;
  language: string;
  operatingPoint: SpeechmaticsOperatingPoint;
  diarization: SpeechmaticsDiarization;
  enablePunctuation: boolean;
}

export interface SpeechmaticsJobRef {
  jobId: string;
  region: SpeechmaticsRegion;
  status: string;
  rawJson: string;
}

export interface SpeechmaticsJobStatusRequest {
  apiKey: string;
  region: SpeechmaticsRegion;
  jobId: string;
}

export interface SpeechmaticsJobStatus {
  jobId: string;
  region: SpeechmaticsRegion;
  status: string;
  duration?: number;
  errors: string[];
  rawJson: string;
}

export interface NormalizedTranscriptSegment {
  id: string;
  sourceVideoId: string;
  startMs: number;
  endMs: number;
  text: string;
  language?: string;
  confidence?: number;
  speakerId?: string;
  providerSegmentId?: string;
}

export interface NormalizedPromptContentSegment {
  id: string;
  sourceVideoId: string;
  startMs: number;
  endMs: number;
  text: string;
  source: "transcript" | "provider-summary";
  evidenceIds: string[];
}

export interface SpeechmaticsTranscriptResult {
  providerId: "speechmatics";
  jobId: string;
  region: SpeechmaticsRegion;
  language: string;
  text: string;
  transcript: NormalizedTranscriptSegment[];
  promptContent: NormalizedPromptContentSegment[];
  rawJson: string;
}

export interface SpeechmaticsUsageResult {
  providerId: "speechmatics";
  region: SpeechmaticsRegion;
  rawJson: string;
  summary: string;
}

export async function transcribeWithOpenAI(
  request: OpenAITranscriptionRequest,
): Promise<OpenAITranscriptionResult> {
  return invoke<OpenAITranscriptionResult>("ai_openai_transcribe", {
    request,
  });
}

export async function testSpeechmaticsConnection(
  config: SpeechmaticsProviderConfig,
): Promise<SpeechmaticsJobStatus> {
  return invoke<SpeechmaticsJobStatus>("test_speechmatics_connection", {
    config,
  });
}

export async function startSpeechmaticsBatchTranscription(
  request: SpeechmaticsStartRequest,
): Promise<SpeechmaticsJobRef> {
  return invoke<SpeechmaticsJobRef>("start_speechmatics_batch_transcription", {
    request,
  });
}

export async function getSpeechmaticsJobStatus(
  request: SpeechmaticsJobStatusRequest,
): Promise<SpeechmaticsJobStatus> {
  return invoke<SpeechmaticsJobStatus>("get_speechmatics_job_status", {
    request,
  });
}

export async function fetchSpeechmaticsTranscript(
  request: SpeechmaticsJobStatusRequest,
): Promise<SpeechmaticsTranscriptResult> {
  return invoke<SpeechmaticsTranscriptResult>("fetch_speechmatics_transcript", {
    request,
  });
}

export async function getSpeechmaticsUsage(
  config: SpeechmaticsProviderConfig,
): Promise<SpeechmaticsUsageResult> {
  return invoke<SpeechmaticsUsageResult>("get_speechmatics_usage", {
    config,
  });
}

export type AnalyzerProviderType =
  | "mock"
  | "azure-video-indexer"
  | "azure-content-understanding"
  | "arabic-asr"
  | "local-whisper";

export interface AnalyzerProviderConfig {
  providerId: string;
  displayName: string;
  endpoint?: string;
  region?: string;
  model?: string;
  languageHint?: string;
  apiKeyRef?: string;
  localModelPath?: string;
}

export interface TranscriptSegment {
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

export interface ClipEvidence {
  type: "transcript" | "speaker" | "scene" | "shot" | "keyframe" | "provider-summary";
  startMs: number;
  endMs: number;
  text: string;
  source: string;
}

export interface PromptContentSegment {
  id: string;
  sourceVideoId: string;
  startMs: number;
  endMs: number;
  text: string;
  source: "transcript" | "scene" | "shot" | "keyframe" | "provider-summary";
  evidenceIds: string[];
}

export interface ClipCandidate {
  sourceVideoId: string;
  startMs: number;
  endMs: number;
  title: string;
  caption: string;
  reason: string;
  confidence: number;
  evidence: ClipEvidence[];
  publishEnabled: boolean;
  scheduledAt: string | null;
}

export interface PromptProfile {
  id: string;
  name: string;
  minDurationMs: number;
  maxDurationMs: number;
  objective: string;
  evidencePolicy: "strict" | "balanced" | "exploratory";
  sensitiveContentMode: "conservative" | "standard";
}

export interface AIAnalysisJob {
  id: string;
  providerId: string;
  sourceVideoId: string;
  status: "queued" | "uploading" | "processing" | "completed" | "failed" | "cancelled";
  progress?: number;
  error?: string;
  createdAt: string;
  updatedAt: string;
}

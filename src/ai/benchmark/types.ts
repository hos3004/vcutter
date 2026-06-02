import type { ClipCandidate, PromptContentSegment, TranscriptSegment } from "../types";

export interface BenchmarkSample {
  id: string;
  name: string;
  mediaPath: string;
  durationMs: number;
  dialect: string;
  audioQuality: "clean" | "medium" | "noisy" | "mixed";
  hasReferenceTranscript: boolean;
  referenceTranscriptPath?: string;
  notes?: string;
}

export interface TranscriptBenchmarkResult {
  wer: number | null;
  cer: number | null;
  averageTimestampDriftMs: number | null;
  diarizationScore: number | null;
  transcriptNotes: string;
}

export interface ClipSelectionBenchmarkResult {
  generatedClipCount: number;
  humanApprovedClipCount: number;
  approvalRate: number;
  clipNotes: string;
}

export interface ProviderBenchmarkResult {
  sampleId: string;
  providerId: string;
  languageSetting: string;
  processingTimeMs: number;
  estimatedCostUsd: number | null;
  transcript: TranscriptSegment[];
  promptContent: PromptContentSegment[];
  clipCandidates: ClipCandidate[];
  transcriptResult: TranscriptBenchmarkResult;
  clipSelectionResult: ClipSelectionBenchmarkResult;
  providerNotes: string;
}

export interface ProviderScore {
  providerId: string;
  transcriptAccuracy: number;
  timestampAccuracy: number;
  clipUsefulness: number;
  cost: number;
  latency: number;
  integrationDifficulty: number;
  privacy: number;
  fileSizeSupport: number;
  weightedScore: number;
}

export interface BenchmarkDecisionMatrix {
  weights: {
    transcriptAccuracy: number;
    timestampAccuracy: number;
    clipUsefulness: number;
    cost: number;
    latency: number;
    integrationDifficulty: number;
    privacy: number;
    fileSizeSupport: number;
  };
  scores: ProviderScore[];
  recommendedProviderId: string | null;
  decisionNotes: string;
}

export interface NormalizedBenchmarkOutput {
  transcript: TranscriptSegment[];
  promptContent: PromptContentSegment[];
  clipCandidates: ClipCandidate[];
}

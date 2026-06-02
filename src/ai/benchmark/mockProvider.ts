import { mockBenchmarkOutput } from "./sampleData";
import type { BenchmarkSample, NormalizedBenchmarkOutput, ProviderBenchmarkResult } from "./types";
import { calculateApprovalRate } from "./scoring";

export interface MockBenchmarkProvider {
  id: "mock";
  name: string;
  analyzeSample(sample: BenchmarkSample, languageSetting?: string): ProviderBenchmarkResult;
}

export const mockBenchmarkProvider: MockBenchmarkProvider = {
  id: "mock",
  name: "Deterministic Mock Provider",
  analyzeSample(sample, languageSetting = "ar-EG") {
    const output = getMockOutput(sample.id);
    const generatedClipCount = output.clipCandidates.length;
    const humanApprovedClipCount = sample.hasReferenceTranscript ? 1 : 0;

    return {
      sampleId: sample.id,
      providerId: "mock",
      languageSetting,
      processingTimeMs: Math.max(250, Math.round(sample.durationMs / 120)),
      estimatedCostUsd: 0,
      transcript: output.transcript,
      promptContent: output.promptContent,
      clipCandidates: output.clipCandidates,
      transcriptResult: {
        wer: sample.hasReferenceTranscript ? 0.18 : null,
        cer: sample.hasReferenceTranscript ? 0.09 : null,
        averageTimestampDriftMs: sample.hasReferenceTranscript ? 320 : null,
        diarizationScore: 80,
        transcriptNotes: "Deterministic sample data for offline scoring checks.",
      },
      clipSelectionResult: {
        generatedClipCount,
        humanApprovedClipCount,
        approvalRate: calculateApprovalRate(generatedClipCount, humanApprovedClipCount),
        clipNotes: "Mock candidates are intentionally stable for regression checks.",
      },
      providerNotes: "Offline mock result. No external API calls are made.",
    };
  },
};

function getMockOutput(sampleId: string): NormalizedBenchmarkOutput {
  const output = mockBenchmarkOutput[sampleId];

  if (output) {
    return output;
  }

  return {
    transcript: [],
    promptContent: [],
    clipCandidates: [],
  };
}

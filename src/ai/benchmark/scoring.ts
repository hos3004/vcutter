import type { BenchmarkDecisionMatrix, ProviderScore } from "./types";

export function calculateApprovalRate(generatedClipCount: number, humanApprovedClipCount: number): number {
  if (generatedClipCount <= 0) {
    return 0;
  }

  return clampScore((humanApprovedClipCount / generatedClipCount) * 100);
}

export function calculateCostPerHour(estimatedCostUsd: number, durationMs: number): number {
  if (estimatedCostUsd < 0 || durationMs <= 0) {
    return 0;
  }

  return estimatedCostUsd / (durationMs / 3_600_000);
}

export function calculateTimestampDriftScore(averageDriftMs: number | null): number {
  if (averageDriftMs === null || averageDriftMs < 0) {
    return 0;
  }

  if (averageDriftMs <= 250) {
    return 100;
  }

  if (averageDriftMs >= 2_000) {
    return 0;
  }

  return clampScore(100 - ((averageDriftMs - 250) / 1_750) * 100);
}

export function calculateWeightedProviderScore(
  score: Omit<ProviderScore, "weightedScore">,
  weights: BenchmarkDecisionMatrix["weights"],
): ProviderScore {
  const totalWeight = Object.values(weights).reduce((sum, weight) => sum + weight, 0);

  if (totalWeight <= 0) {
    return { ...score, weightedScore: 0 };
  }

  const weightedTotal =
    score.transcriptAccuracy * weights.transcriptAccuracy +
    score.timestampAccuracy * weights.timestampAccuracy +
    score.clipUsefulness * weights.clipUsefulness +
    score.cost * weights.cost +
    score.latency * weights.latency +
    score.integrationDifficulty * weights.integrationDifficulty +
    score.privacy * weights.privacy +
    score.fileSizeSupport * weights.fileSizeSupport;

  return {
    ...score,
    weightedScore: clampScore(weightedTotal / totalWeight),
  };
}

function clampScore(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }

  return Math.max(0, Math.min(100, value));
}

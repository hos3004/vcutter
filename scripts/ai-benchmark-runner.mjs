import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const manifestArg = process.argv[2];

if (!manifestArg) {
  console.error("Usage: npm run ai:benchmark -- benchmark/samples/sample-manifest.example.json");
  process.exit(1);
}

const manifestPath = path.resolve(repoRoot, manifestArg);
const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
const samples = validateManifest(manifest);

const runId = createRunId();
const provider = {
  id: "mock",
  name: "Deterministic Mock Provider",
};
const mockOutputBySampleId = createMockOutputBySampleId();

const sampleResults = samples.map((sample) => runMockProvider(sample));
const aggregate = aggregateResults(sampleResults);
const weights = {
  transcriptAccuracy: 30,
  timestampAccuracy: 15,
  clipUsefulness: 25,
  cost: 10,
  latency: 5,
  integrationDifficulty: 5,
  privacy: 5,
  fileSizeSupport: 5,
};

const providerScore = calculateWeightedProviderScore(
  {
    providerId: provider.id,
    transcriptAccuracy: aggregate.transcriptScore,
    timestampAccuracy: aggregate.timestampScore,
    clipUsefulness: aggregate.clipUsefulnessScore,
    cost: 100,
    latency: aggregate.latencyScore,
    integrationDifficulty: 95,
    privacy: 100,
    fileSizeSupport: 80,
  },
  weights,
);

const report = {
  runId,
  timestamp: new Date().toISOString(),
  providerId: provider.id,
  providerName: provider.name,
  manifestPath: path.relative(repoRoot, manifestPath).replaceAll("\\", "/"),
  samplesTested: sampleResults.length,
  transcriptScore: aggregate.transcriptScore,
  timestampScore: aggregate.timestampScore,
  clipUsefulnessScore: aggregate.clipUsefulnessScore,
  estimatedCostPerHour: 0,
  weightedFinalScore: providerScore.weightedScore,
  weights,
  samples: sampleResults,
  notes: [
    "Mock provider only. No real video files are read.",
    "No API keys, cloud uploads, or network calls are used.",
    "Use this report to validate benchmark workflow structure before adding real provider adapters.",
  ],
  limitations: [
    "Transcript WER/CER values are deterministic mock values.",
    "Timestamp drift is simulated for workflow validation.",
    "Clip approvals are simulated from sample metadata and must not be treated as real quality evidence.",
  ],
};

const reportsDir = path.join(repoRoot, "benchmark", "reports");
await mkdir(reportsDir, { recursive: true });

const jsonReportPath = path.join(reportsDir, `${runId}.json`);
const markdownReportPath = path.join(reportsDir, `${runId}.md`);
await writeFile(jsonReportPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
await writeFile(markdownReportPath, renderMarkdownReport(report), "utf8");

console.log(`AI benchmark report written: ${path.relative(repoRoot, jsonReportPath)}`);
console.log(`AI benchmark summary written: ${path.relative(repoRoot, markdownReportPath)}`);
console.log(`Weighted final score: ${report.weightedFinalScore.toFixed(2)}`);

function validateManifest(value) {
  if (!value || !Array.isArray(value.samples)) {
    throw new Error("Manifest must contain a samples array.");
  }

  return value.samples.map((sample, index) => {
    const requiredFields = [
      "id",
      "name",
      "localVideoPath",
      "durationSeconds",
      "dialect",
      "contentType",
      "audioQuality",
      "hasReferenceTranscript",
      "referenceTranscriptPath",
      "notes",
    ];

    for (const field of requiredFields) {
      if (!(field in sample)) {
        throw new Error(`Sample at index ${index} is missing required field: ${field}`);
      }
    }

    if (typeof sample.durationSeconds !== "number" || sample.durationSeconds <= 0) {
      throw new Error(`Sample ${sample.id} must have a positive durationSeconds value.`);
    }

    return sample;
  });
}

function runMockProvider(sample) {
  const output = mockOutputBySampleId[sample.id] ?? createFallbackMockOutput(sample);
  const generatedClipCount = output.clipCandidates.length;
  const humanApprovedClipCount = sample.hasReferenceTranscript ? Math.min(1, generatedClipCount) : 0;
  const durationMs = sample.durationSeconds * 1000;
  const processingTimeMs = Math.max(250, Math.round(durationMs / 120));
  const averageTimestampDriftMs = sample.hasReferenceTranscript ? 320 : null;
  const approvalRate = calculateApprovalRate(generatedClipCount, humanApprovedClipCount);

  return {
    sampleId: sample.id,
    sampleName: sample.name,
    durationSeconds: sample.durationSeconds,
    dialect: sample.dialect,
    contentType: sample.contentType,
    audioQuality: sample.audioQuality,
    providerId: provider.id,
    providerName: provider.name,
    languageSetting: process.env.BENCHMARK_LANGUAGE || "ar-EG",
    processingTimeMs,
    estimatedCostUsd: 0,
    estimatedCostPerHour: calculateCostPerHour(0, durationMs),
    transcriptScore: sample.hasReferenceTranscript ? 82 : 65,
    timestampScore: calculateTimestampDriftScore(averageTimestampDriftMs),
    clipUsefulnessScore: approvalRate,
    wer: sample.hasReferenceTranscript ? 0.18 : null,
    cer: sample.hasReferenceTranscript ? 0.09 : null,
    averageTimestampDriftMs,
    diarizationScore: sample.contentType === "guest_interview" || sample.contentType === "overlapping_speech" ? 75 : 90,
    generatedClipCount,
    humanApprovedClipCount,
    approvalRate,
    transcript: output.transcript,
    clipCandidates: output.clipCandidates,
    notes: "Deterministic mock result. No media was opened or uploaded.",
  };
}

function aggregateResults(results) {
  return {
    transcriptScore: average(results.map((result) => result.transcriptScore)),
    timestampScore: average(results.map((result) => result.timestampScore)),
    clipUsefulnessScore: average(results.map((result) => result.clipUsefulnessScore)),
    latencyScore: average(results.map((result) => calculateLatencyScore(result.processingTimeMs, result.durationSeconds))),
  };
}

function calculateApprovalRate(generatedClipCount, humanApprovedClipCount) {
  if (generatedClipCount <= 0) {
    return 0;
  }

  return clampScore((humanApprovedClipCount / generatedClipCount) * 100);
}

function calculateCostPerHour(estimatedCostUsd, durationMs) {
  if (estimatedCostUsd < 0 || durationMs <= 0) {
    return 0;
  }

  return estimatedCostUsd / (durationMs / 3_600_000);
}

function calculateTimestampDriftScore(averageDriftMs) {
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

function calculateWeightedProviderScore(score, weights) {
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

function calculateLatencyScore(processingTimeMs, durationSeconds) {
  const realtimeRatio = processingTimeMs / (durationSeconds * 1000);

  if (realtimeRatio <= 0.05) {
    return 100;
  }

  if (realtimeRatio >= 1) {
    return 0;
  }

  return clampScore(100 - realtimeRatio * 100);
}

function average(values) {
  if (values.length === 0) {
    return 0;
  }

  return clampScore(values.reduce((sum, value) => sum + value, 0) / values.length);
}

function clampScore(value) {
  if (!Number.isFinite(value)) {
    return 0;
  }

  return Math.max(0, Math.min(100, value));
}

function createRunId() {
  return `mock-benchmark-${new Date().toISOString().replace(/[:.]/g, "-")}`;
}

function createFallbackMockOutput(sample) {
  return {
    transcript: [
      {
        id: `${sample.id}-mock-transcript-1`,
        sourceVideoId: sample.id,
        startMs: 10_000,
        endMs: 30_000,
        text: "مقطع تجريبي ثابت لاختبار مسار القياس فقط",
        language: "ar-EG",
        confidence: 0.75,
        speakerId: "speaker_1",
      },
    ],
    clipCandidates: [
      {
        sourceVideoId: sample.id,
        startMs: 10_000,
        endMs: 30_000,
        title: "مقطع تجريبي",
        caption: "اختبار مسار القياس فقط.",
        reason: "Fallback deterministic mock candidate for manifest samples.",
        confidence: 0.7,
        evidence: [
          {
            type: "transcript",
            startMs: 10_000,
            endMs: 30_000,
            text: "اختبار مسار القياس",
            source: `${sample.id}-mock-transcript-1`,
          },
        ],
        publishEnabled: false,
        scheduledAt: null,
      },
    ],
  };
}

function renderMarkdownReport(report) {
  const sampleRows = report.samples
    .map(
      (sample) =>
        `| ${sample.sampleName} | ${sample.contentType} | ${sample.transcriptScore.toFixed(1)} | ${sample.timestampScore.toFixed(1)} | ${sample.clipUsefulnessScore.toFixed(1)} | ${sample.generatedClipCount} | ${sample.humanApprovedClipCount} |`,
    )
    .join("\n");

  return `# AI Benchmark Report

Run ID: ${report.runId}

Timestamp: ${report.timestamp}

Provider: ${report.providerName} (${report.providerId})

Samples tested: ${report.samplesTested}

Weighted final score: ${report.weightedFinalScore.toFixed(2)}

## Aggregate Scores

| Metric | Score |
|---|---:|
| Transcript | ${report.transcriptScore.toFixed(1)} |
| Timestamp | ${report.timestampScore.toFixed(1)} |
| Clip usefulness | ${report.clipUsefulnessScore.toFixed(1)} |
| Estimated cost per hour | $${report.estimatedCostPerHour.toFixed(2)} |

## Samples

| Sample | Type | Transcript | Timestamp | Clip usefulness | Generated clips | Approved clips |
|---|---|---:|---:|---:|---:|---:|
${sampleRows}

## Notes

${report.notes.map((note) => `- ${note}`).join("\n")}

## Limitations

${report.limitations.map((limitation) => `- ${limitation}`).join("\n")}
`;
}

function createMockOutputBySampleId() {
  return {
  "sample-egyptian-presenter-clean": {
    transcript: [
      {
        id: "mock-transcript-1",
        sourceVideoId: "sample-egyptian-presenter-clean",
        startMs: 12_000,
        endMs: 26_000,
        text: "النهاردة هنتكلم عن أهم نقطة في الموضوع وازاي نفهمها ببساطة",
        language: "ar-EG",
        confidence: 0.92,
        speakerId: "speaker_1",
      },
      {
        id: "mock-transcript-2",
        sourceVideoId: "sample-egyptian-presenter-clean",
        startMs: 26_000,
        endMs: 48_000,
        text: "المثال ده بيوضح ليه اختيار المقطع الصح أهم من طول الفيديو",
        language: "ar-EG",
        confidence: 0.9,
        speakerId: "speaker_1",
      },
    ],
    clipCandidates: [
      {
        sourceVideoId: "sample-egyptian-presenter-clean",
        startMs: 12_000,
        endMs: 48_000,
        title: "اختيار المقطع الصح",
        caption: "المقطع الصح أهم من طول الفيديو.",
        reason: "Clear hook with a concise explanation and grounded transcript evidence.",
        confidence: 0.86,
        evidence: [
          {
            type: "transcript",
            startMs: 26_000,
            endMs: 48_000,
            text: "اختيار المقطع الصح أهم من طول الفيديو",
            source: "mock-transcript-2",
          },
        ],
        publishEnabled: false,
        scheduledAt: null,
      },
    ],
  },
  "sample-interview-overlap-noise": {
    transcript: [
      {
        id: "mock-transcript-3",
        sourceVideoId: "sample-interview-overlap-noise",
        startMs: 18_000,
        endMs: 36_000,
        text: "السؤال هنا مهم لأن الإجابة بتفرق حسب السياق",
        language: "ar-EG",
        confidence: 0.78,
        speakerId: "speaker_1",
      },
      {
        id: "mock-transcript-4",
        sourceVideoId: "sample-interview-overlap-noise",
        startMs: 36_000,
        endMs: 62_000,
        text: "بالضبط وده اللي خلاني أغير رأيي بعد التجربة",
        language: "ar-EG",
        confidence: 0.74,
        speakerId: "speaker_2",
      },
    ],
    clipCandidates: [
      {
        sourceVideoId: "sample-interview-overlap-noise",
        startMs: 18_000,
        endMs: 62_000,
        title: "الإجابة حسب السياق",
        caption: "ليه السياق ممكن يغير الإجابة؟",
        reason: "Two-speaker exchange with a clear question-answer structure.",
        confidence: 0.72,
        evidence: [
          {
            type: "transcript",
            startMs: 18_000,
            endMs: 36_000,
            text: "الإجابة بتفرق حسب السياق",
            source: "mock-transcript-3",
          },
        ],
        publishEnabled: false,
        scheduledAt: null,
      },
    ],
  },
  };
}

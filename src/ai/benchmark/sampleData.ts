import type { BenchmarkSample, NormalizedBenchmarkOutput } from "./types";

export const benchmarkSamples: BenchmarkSample[] = [
  {
    id: "sample-egyptian-presenter-clean",
    name: "Egyptian presenter clean speech",
    mediaPath: "samples/egyptian_presenter_clean_001.mp4",
    durationMs: 420000,
    dialect: "Egyptian Arabic",
    audioQuality: "clean",
    hasReferenceTranscript: true,
    referenceTranscriptPath: "samples/reference/egyptian_presenter_clean_001.json",
    notes: "Presenter-only speech with minimal background noise.",
  },
  {
    id: "sample-interview-overlap-noise",
    name: "Egyptian interview with overlap",
    mediaPath: "samples/interview_overlap_medium_noise_002.mp4",
    durationMs: 540000,
    dialect: "Egyptian Arabic",
    audioQuality: "medium",
    hasReferenceTranscript: false,
    notes: "Guest interview with occasional overlapping speech.",
  },
];

export const mockBenchmarkOutput: Record<string, NormalizedBenchmarkOutput> = {
  "sample-egyptian-presenter-clean": {
    transcript: [
      {
        id: "mock-transcript-1",
        sourceVideoId: "sample-egyptian-presenter-clean",
        startMs: 12000,
        endMs: 26000,
        text: "النهاردة هنتكلم عن أهم نقطة في الموضوع وازاي نفهمها ببساطة",
        language: "ar-EG",
        confidence: 0.92,
        speakerId: "speaker_1",
      },
      {
        id: "mock-transcript-2",
        sourceVideoId: "sample-egyptian-presenter-clean",
        startMs: 26000,
        endMs: 48000,
        text: "المثال ده بيوضح ليه اختيار المقطع الصح أهم من طول الفيديو",
        language: "ar-EG",
        confidence: 0.9,
        speakerId: "speaker_1",
      },
    ],
    promptContent: [
      {
        id: "mock-prompt-1",
        sourceVideoId: "sample-egyptian-presenter-clean",
        startMs: 12000,
        endMs: 48000,
        text: "Strong explanatory segment about choosing the right clip.",
        source: "transcript",
        evidenceIds: ["mock-transcript-1", "mock-transcript-2"],
      },
    ],
    clipCandidates: [
      {
        sourceVideoId: "sample-egyptian-presenter-clean",
        startMs: 12000,
        endMs: 48000,
        title: "اختيار المقطع الصح",
        caption: "المقطع الصح أهم من طول الفيديو.",
        reason: "Clear hook with a concise explanation and grounded transcript evidence.",
        confidence: 0.86,
        evidence: [
          {
            type: "transcript",
            startMs: 26000,
            endMs: 48000,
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
        startMs: 18000,
        endMs: 36000,
        text: "السؤال هنا مهم لأن الإجابة بتفرق حسب السياق",
        language: "ar-EG",
        confidence: 0.78,
        speakerId: "speaker_1",
      },
      {
        id: "mock-transcript-4",
        sourceVideoId: "sample-interview-overlap-noise",
        startMs: 36000,
        endMs: 62000,
        text: "بالضبط وده اللي خلاني أغير رأيي بعد التجربة",
        language: "ar-EG",
        confidence: 0.74,
        speakerId: "speaker_2",
      },
    ],
    promptContent: [
      {
        id: "mock-prompt-2",
        sourceVideoId: "sample-interview-overlap-noise",
        startMs: 18000,
        endMs: 62000,
        text: "Interview exchange with a context-dependent answer.",
        source: "transcript",
        evidenceIds: ["mock-transcript-3", "mock-transcript-4"],
      },
    ],
    clipCandidates: [
      {
        sourceVideoId: "sample-interview-overlap-noise",
        startMs: 18000,
        endMs: 62000,
        title: "الإجابة حسب السياق",
        caption: "ليه السياق ممكن يغير الإجابة؟",
        reason: "Two-speaker exchange with a clear question-answer structure.",
        confidence: 0.72,
        evidence: [
          {
            type: "transcript",
            startMs: 18000,
            endMs: 36000,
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

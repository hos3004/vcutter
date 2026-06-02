# VCutter AI Benchmark Runbook

Status: Phase B0 benchmark kit only. This workflow does not connect AI to the VCutter runtime, export flow, Telegram flow, manual editor, or Process All.

## Goal

Compare AI/ASR providers on real Arabic/Egyptian video samples before choosing any production AI provider.

Providers prepared for comparison:

- Azure AI Video Indexer
- Azure Content Understanding
- Munsit or another Arabic ASR specialist
- OpenAI transcription or Whisper fallback
- Mock provider for offline testing
- Speechmatics Batch Speech-to-Text as the first real Arabic benchmark adapter

## 1. Select Test Samples

Use 5-10 real Arabic/Egyptian samples. Recommended duration is 5-10 minutes per sample.

The set should include:

- Egyptian dialect presenter-only speech
- Guest interview speech
- Religious, political, sports, or other specialized terminology if relevant to the channel
- Overlapping speech where available
- Weak, noisy, compressed, or phone-recorded audio
- Intro/outro segments
- Mixed Arabic-English speech if common in the source material

Name samples consistently, for example:

```text
egyptian_presenter_clean_001.mp4
interview_overlap_medium_noise_002.mp4
specialized_terms_low_audio_003.mp4
```

## 2. Prepare Reference Transcripts

At least 2-3 samples should have manually corrected reference transcripts. These are required for meaningful WER/CER scoring.

Recommended reference format:

```json
[
  {
    "startMs": 0,
    "endMs": 4200,
    "speakerId": "speaker_1",
    "text": "النص المصحح هنا"
  }
]
```

If no reference transcript exists, record qualitative transcript quality notes and skip WER/CER for that sample.

## 3. Configure Environment

Copy `.env.example` to `.env` locally and fill only the providers being tested. `.env` is ignored by Git.

Required defaults:

```text
BENCHMARK_LANGUAGE=ar-EG
BENCHMARK_PROVIDER=mock
```

Provider keys must come only from `.env` or process environment variables. Never commit secrets.

Speechmatics benchmark variables:

```text
BENCHMARK_PROVIDER=speechmatics
SPEECHMATICS_API_KEY=
SPEECHMATICS_REGION=eu1
BENCHMARK_LANGUAGE=ar
```

Speechmatics calls use `Authorization: Bearer API_KEY`. Jobs are region-bound: a job created in EU1 must be polled and fetched from EU1.

## 4. Create a Local Sample Manifest

Phase B1 adds a local sample pack structure:

```text
benchmark/
  samples/
    README.md
    sample-manifest.example.json
  results/
    .gitkeep
  reports/
    .gitkeep
```

Create your own manifest by copying `benchmark/samples/sample-manifest.example.json`.

Each sample entry contains metadata only:

- `id`
- `name`
- `localVideoPath`
- `durationSeconds`
- `dialect`
- `contentType`
- `audioQuality`
- `hasReferenceTranscript`
- `referenceTranscriptPath`
- `notes`

`localVideoPath` points to a local video file. Real videos must not be committed. Use ignored folders such as `benchmark/samples/videos/` or `benchmark/samples/private/`.

Allowed content type examples:

- `presenter_only`
- `guest_interview`
- `religious_terms`
- `noisy_audio`
- `overlapping_speech`
- `intro_outro`

## 5. Run the Mock Benchmark

Phase B1 includes a local mock-only runner. It validates the benchmark workflow without reading video files, calling real providers, uploading media, or requiring API keys.

Run:

```bash
npm run ai:benchmark -- benchmark/samples/sample-manifest.example.json
```

Reports are written to:

```text
benchmark/reports/
```

The runner writes both JSON and Markdown reports. Generated reports can be committed only when they are synthetic/mock and contain no private media text.

To run Speechmatics:

```powershell
$env:BENCHMARK_PROVIDER="speechmatics"
npm run ai:benchmark -- benchmark/samples/sample-manifest.example.json
```

The runner uploads local media to Speechmatics cloud, polls the batch job in the selected region, fetches `json-v2`, writes normalized transcripts under `benchmark/results/private/`, and writes benchmark reports under `benchmark/reports/`.

## 6. Run Provider Tests

Phase B0 includes a deterministic mock provider and pure scoring utilities. Real providers should later be implemented as adapters that return normalized output:

- `TranscriptSegment[]`
- `PromptContentSegment[]`
- `ClipCandidate[]`

Recommended manual procedure for each provider:

1. Run the same sample set through the provider.
2. Normalize output into VCutter benchmark types.
3. Record processing start/end time.
4. Estimate cost using provider pricing and processed duration.
5. Compare transcripts against reference transcripts where available.
6. Review suggested clips manually and count approved clips.
7. Fill `AI_BENCHMARK_RESULTS_TEMPLATE.md`.

Speechmatics Phase B2 returns normalized transcript segments with timestamps and speaker labels when diarization is available. WER/CER remain pending until corrected reference transcript scoring is implemented.

## 7. Compare WER/CER

Word Error Rate measures word-level transcript errors:

```text
WER = (substitutions + insertions + deletions) / reference word count
```

Character Error Rate measures character-level errors:

```text
CER = (substitutions + insertions + deletions) / reference character count
```

For Arabic, normalize obvious punctuation and spacing before comparison. Keep raw provider text available for audit.

## 8. Score Timestamp Accuracy

For each segment with reference timing, calculate absolute drift:

```text
driftMs = average(abs(predictedStartMs - referenceStartMs), abs(predictedEndMs - referenceEndMs))
```

Suggested scoring:

- 90-100: average drift below 250 ms
- 75-89: average drift below 500 ms
- 50-74: average drift below 1000 ms
- 25-49: average drift below 2000 ms
- 0-24: average drift above 2000 ms

## 9. Score Clip Candidate Usefulness

Have a human reviewer approve or reject generated clip candidates. Approval rate is:

```text
approved clips / generated clips
```

Also record:

- Whether the clip starts and ends cleanly
- Whether the title is accurate
- Whether the caption is grounded in evidence
- Whether the clip has a real hook
- Whether the segment is safe to publish

## 10. Record Cost and Latency

For each provider and sample record:

- Processing time in seconds
- Estimated cost for that sample
- Cost per hour using normalized duration
- Any minimum charge, free quota, or preview limitation
- Upload time separately when possible

## 11. Decision Matrix

Use a 0-100 score. Suggested weights:

| Category | Weight |
|---|---:|
| Arabic transcript accuracy | 30 |
| Timestamp accuracy | 15 |
| Clip usefulness / human approval rate | 25 |
| Cost | 10 |
| Latency | 5 |
| Integration difficulty | 5 |
| Privacy | 5 |
| File size support | 5 |

Weights are configurable per benchmark round, but must sum to 100.

## 12. Pick a Winner

Choose the provider with the best weighted score only if:

- It handles Egyptian Arabic acceptably on real samples.
- It has predictable pricing for expected monthly usage.
- It can return or support timestamps precise enough for clip creation.
- It fits VCutter privacy expectations.
- It can be integrated behind the provider interface without changing the manual workflow.

If no provider passes, continue with manual workflow and repeat the benchmark with better candidates.

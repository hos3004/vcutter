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

## 4. Run Provider Tests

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

## 5. Compare WER/CER

Word Error Rate measures word-level transcript errors:

```text
WER = (substitutions + insertions + deletions) / reference word count
```

Character Error Rate measures character-level errors:

```text
CER = (substitutions + insertions + deletions) / reference character count
```

For Arabic, normalize obvious punctuation and spacing before comparison. Keep raw provider text available for audit.

## 6. Score Timestamp Accuracy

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

## 7. Score Clip Candidate Usefulness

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

## 8. Record Cost and Latency

For each provider and sample record:

- Processing time in seconds
- Estimated cost for that sample
- Cost per hour using normalized duration
- Any minimum charge, free quota, or preview limitation
- Upload time separately when possible

## 9. Decision Matrix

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

## 10. Pick a Winner

Choose the provider with the best weighted score only if:

- It handles Egyptian Arabic acceptably on real samples.
- It has predictable pricing for expected monthly usage.
- It can return or support timestamps precise enough for clip creation.
- It fits VCutter privacy expectations.
- It can be integrated behind the provider interface without changing the manual workflow.

If no provider passes, continue with manual workflow and repeat the benchmark with better candidates.

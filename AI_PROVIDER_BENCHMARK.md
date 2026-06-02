# VCutter AI Provider Benchmark Plan

Status: Phase A plan only. Do not upload real videos automatically.

## Objective

Measure provider suitability for Arabic/Egyptian AI-assisted clip discovery before implementing production AI workflows.

## Benchmark Sample Set

Use 5 to 10 clips. Each clip should be 5 to 10 minutes.

Recommended coverage:

- Presenter-only speech.
- Guest or interview speech.
- Egyptian dialect.
- Mixed Modern Standard Arabic and dialect.
- Religious, political, legal, cultural, or domain-specific terms if relevant to the client's content.
- Noisy, compressed, or archive-like audio.
- Overlapping speech if available.
- At least one clip with scene changes.
- At least one clip with minimal visual change but dense speech.

Use approved test content only. Do not use private client material with cloud providers without explicit approval.

## Providers Under Test

1. Azure AI Video Indexer.
2. Azure Content Understanding.
3. Arabic ASR Specialist + LLM:
   - Munsit.
   - Intella.
   - Deepgram Arabic.
   - NeuralSpace only if service availability is confirmed despite its shutdown notice.
4. Local/Whisper fallback.
5. Mock Provider.
6. Speechmatics Batch Speech-to-Text.

### Speechmatics Batch Speech-to-Text

Status: first real Arabic benchmark adapter in Phase B2.

Implementation notes:

- Authentication uses `Authorization: Bearer API_KEY`.
- Batch jobs are SaaS-region bound.
- Supported default regions in AI Lab: EU1, US1, AU1.
- Default region is EU1.
- Default language is `ar`.
- Output is fetched as `json-v2`.
- Audio/video is uploaded to Speechmatics cloud for processing.
- Usage endpoint can help estimate processed duration, but pricing/free minutes must be verified from the user account.
- Future production path should extract and compress audio locally with FFmpeg before upload.

Azure remains optional for video insights. OpenAI remains available as a fallback and smoke-test provider.

## Benchmark Inputs

For each sample:

- `sampleId`
- source file name
- duration
- language/dialect notes
- speaker count
- noise level
- content sensitivity
- reference transcript availability
- expected interesting moments

## Metrics

### ASR Quality

- WER if a reference transcript exists.
- CER for Arabic spelling and morphology sensitivity.
- Dialect quality score from human reviewer.
- Proper noun and terminology accuracy.
- Code-switching accuracy.

### Timing Quality

- Segment timestamp drift.
- Word timestamp availability and reliability.
- Start/end suitability for clipping.
- Scene/shot timestamp usefulness when visual output exists.

### Speaker Quality

- Speaker diarization accuracy.
- Speaker turn boundary quality.
- Overlap handling.
- Speaker label stability across the clip.

### Clip Candidate Quality

- Candidate relevance.
- Self-contained start/end.
- Evidence quality.
- Caption usefulness.
- Reason clarity.
- Confidence calibration.
- Human approval rate.

### Operational Metrics

- Processing time per media hour.
- Cost per media hour.
- Upload and duration limits.
- API throttling.
- Retry behavior.
- Privacy risk.
- Integration difficulty.

## Benchmark Procedure

1. Prepare approved sample media.
2. Create reference transcripts for at least 2 samples.
3. Run each provider with equivalent language/dialect settings.
4. Normalize output to VCutter provider structures.
5. Run identical Prompt Profile instructions for clip selection.
6. Validate candidates with the schema in `AI_CLIP_SELECTION_SCHEMA.md`.
7. Human reviewer approves, rejects, or edits each candidate.
8. Record metrics in a benchmark sheet.
9. Compare provider outputs with the decision matrix in `AI_ANALYSIS_LAB_PHASE_A.md`.

## Prompt Profile Test Set

Use at least three profile styles:

- Short social highlight: 30-90 seconds, strong hook, high shareability.
- Informational excerpt: 1-3 minutes, clear answer/explanation.
- Sensitive-context clip: requires exact evidence, conservative confidence, no sensational captioning.

## Pass Criteria For Phase B Provider

A provider is eligible for production integration only if:

- It produces stable timestamps suitable for FFmpeg export.
- It supports or can be paired with useful diarization for multi-speaker content.
- Its Arabic/Egyptian transcript quality is acceptable to a human reviewer.
- It can produce evidence-grounded clip candidates through the LLM layer.
- It has clear pricing and privacy terms.
- It can be mocked and tested without live API calls.

## Reporting Template

For each provider:

| Metric | Result | Notes |
|---|---|---|
| WER/CER |  |  |
| Timestamp drift |  |  |
| Diarization |  |  |
| Egyptian dialect quality |  |  |
| Candidate approval rate |  |  |
| Cost/hour |  |  |
| Processing time/hour |  |  |
| Upload limits |  |  |
| Privacy risk |  |  |
| Integration difficulty |  |  |

## Expected Outcome

Mock Provider should be implemented first for workflow testing. Arabic ASR Specialist + LLM is the likely primary path if benchmark quality is strong. Azure AI Video Indexer remains useful for visual insights and large URL/SAS uploads. Azure Content Understanding is promising if structured video extraction proves stable and affordable.

# VCutter AI Lab Test Build

Status: separate test build for real OpenAI transcription checks.

This build is intentionally separate from normal VCutter:

- Product name: `VCutter AI Lab`
- App identifier: `com.vcutter.ailab`
- Manual import, editor, export, Telegram, and Process All remain unchanged.
- The AI Lab page is for provider testing only.

## What It Can Test

The AI Lab page can send one local audio/video file to OpenAI speech-to-text and show the returned transcript.

It can also send one local audio/video file to Speechmatics Batch Speech-to-Text, poll the job, fetch `json-v2`, and show normalized timestamped segments.

Supported local file types:

- `mp3`
- `mp4`
- `mpeg`
- `mpga`
- `m4a`
- `wav`
- `webm`

Maximum upload size for this test build is 25 MB.

## How To Test

1. Open `VCutter AI Lab`.
2. Go to the `AI Lab` tab.
3. Paste an OpenAI API key.
4. Pick a model:
   - `gpt-4o-mini-transcribe`
   - `gpt-4o-transcribe`
   - `whisper-1`
5. Keep language as `ar` for Arabic.
6. Select a small media file under 25 MB.
7. Press `Run transcription`.

The API key is passed to the backend for that request only. It is not saved in project JSON, app store, benchmark reports, or source files.

## How To Test Speechmatics

1. Open `VCutter AI Lab`.
2. Go to the `AI Lab` tab.
3. Select `Speechmatics Batch`.
4. Paste a Speechmatics API key.
5. Keep region as `EU1` unless your account/sample must use another SaaS region.
6. Keep language as `ar`.
7. Keep operating point as `enhanced`.
8. Keep diarization as `speaker`.
9. Select a small Arabic audio/video sample.
10. Press `Run transcription`.

Speechmatics jobs are region-bound. If a job is created in EU1, status and transcript fetch must also use EU1.

## Current Limits

- No Azure adapter yet.
- No Munsit adapter yet.
- No automatic clip creation.
- No export automation.
- No Telegram automation.
- No benchmark decision matrix integration from the UI yet.

## Automation Database Test

1. Open `VCutter AI Lab`.
2. Go to `AI Lab`.
3. Scroll to `Automation SQLite Schema`.
4. Confirm schema version and table names appear.

This previews the future automation schema only. Runtime SQLite initialization is deferred to avoid antivirus false positives from native SQLite build scripts. It does not watch folders, cut clips, or publish to Telegram.

## Source

This test uses OpenAI's audio transcription endpoint:

https://platform.openai.com/docs/guides/speech-to-text

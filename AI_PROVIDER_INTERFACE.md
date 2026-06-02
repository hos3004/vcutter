# VCutter AI Provider Interface

Status: design contract only. No provider is connected to the app runtime in Phase A.

## Design Rule

The VCutter app core consumes normalized structures only. Provider adapters translate vendor-specific responses into these structures. Azure, Munsit, Intella, Deepgram, Whisper, and mock response shapes must not leak into the core workflow.

## AnalyzerProvider

```ts
interface AnalyzerProvider {
  id: string;
  name: string;
  providerType: AnalyzerProviderType;

  testConnection(config: AnalyzerProviderConfig): Promise<ProviderHealth>;
  analyzeMedia(request: AnalyzeMediaRequest): Promise<AIAnalysisJob>;
  getJobStatus(jobId: string): Promise<AIAnalysisJob>;
  cancelJob(jobId: string): Promise<void>;

  getTranscript(jobId: string): Promise<TranscriptSegment[]>;
  getSegments(jobId: string): Promise<SpeakerSegment[]>;
  getVisualInsights(jobId: string): Promise<VisualInsights>;
  getPromptContent(jobId: string): Promise<PromptContentSegment[]>;
}
```

## Provider Types

```ts
type AnalyzerProviderType =
  | "mock"
  | "azure-video-indexer"
  | "azure-content-understanding"
  | "arabic-asr"
  | "local-whisper";
```

## Common Models

### AnalyzerProviderConfig

```ts
interface AnalyzerProviderConfig {
  providerId: string;
  displayName: string;
  endpoint?: string;
  region?: string;
  model?: string;
  languageHint?: string;
  apiKeyRef?: string;
  localModelPath?: string;
}
```

`apiKeyRef` is a reference to a secure local secret store entry, not the secret value.

### AnalyzeMediaRequest

```ts
interface AnalyzeMediaRequest {
  sourceVideoId: string;
  mediaPath: string;
  durationMs: number;
  languageHint?: string;
  promptProfileId?: string;
  allowUpload: boolean;
}
```

`allowUpload` must be explicit. Cloud providers must refuse work if it is false.

### AIAnalysisJob

```ts
interface AIAnalysisJob {
  id: string;
  providerId: string;
  sourceVideoId: string;
  status: "queued" | "uploading" | "processing" | "completed" | "failed" | "cancelled";
  progress?: number;
  error?: string;
  createdAt: string;
  updatedAt: string;
}
```

### TranscriptSegment

```ts
interface TranscriptSegment {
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
```

### SpeakerSegment

```ts
interface SpeakerSegment {
  id: string;
  sourceVideoId: string;
  speakerId: string;
  startMs: number;
  endMs: number;
  confidence?: number;
}
```

### VideoScene

```ts
interface VideoScene {
  id: string;
  sourceVideoId: string;
  startMs: number;
  endMs: number;
  description?: string;
  confidence?: number;
}
```

### VideoShot

```ts
interface VideoShot {
  id: string;
  sceneId?: string;
  sourceVideoId: string;
  startMs: number;
  endMs: number;
  keyframeIds: string[];
}
```

### KeyframeReference

```ts
interface KeyframeReference {
  id: string;
  sourceVideoId: string;
  timeMs: number;
  localPath?: string;
  remoteUrl?: string;
  description?: string;
}
```

### PromptContentSegment

```ts
interface PromptContentSegment {
  id: string;
  sourceVideoId: string;
  startMs: number;
  endMs: number;
  text: string;
  source: "transcript" | "scene" | "shot" | "keyframe" | "provider-summary";
  evidenceIds: string[];
}
```

### ClipCandidate

```ts
interface ClipCandidate {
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
```

## Adapter Responsibilities

Each adapter must:

- Validate provider config without exposing secrets.
- Refuse upload when `allowUpload` is false.
- Convert provider timestamps to milliseconds.
- Normalize speaker labels.
- Preserve provider IDs for traceability.
- Surface provider errors as safe user-facing messages plus technical logs.
- Avoid creating VCutter clips directly.

## Core Responsibilities

The app core must:

- Store normalized analysis results separately from manual project clips.
- Run schema validation before showing candidate clips.
- Require human approval before creating real project clips.
- Keep export and Telegram scheduling unchanged until approved candidates are converted into manual clips.

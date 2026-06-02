# VCutter AI Analysis Lab - Phase A

Status: research and architecture only. No production AI workflow is integrated.

## Recommendation

Build VCutter AI around a provider-agnostic, transcript-first, human-reviewed pipeline:

1. Analyze media with a provider adapter.
2. Normalize provider output into transcript, speaker, scene, shot, keyframe, and prompt-content structures.
3. Run clip selection against normalized transcript-first evidence.
4. Validate candidate clips against a strict schema.
5. Require human approval before creating real clips.
6. Reuse the existing manual export and Telegram queue only after review.

Phase B should implement a Mock Provider first, then benchmark Arabic ASR Specialist + LLM providers against Azure options before choosing a production provider.

## Why Provider-Agnostic

Azure AI Video Indexer is useful, but it should not become the core engine. VCutter's target content is likely Arabic/Egyptian talking-head, interview, media, religious, political, or archive-like audio. Accuracy will depend more on dialect ASR quality and timestamp quality than on a single vendor's visual insight bundle.

A provider interface lets VCutter compare:

- Azure AI Video Indexer.
- Azure Content Understanding.
- Arabic ASR Specialist + LLM.
- Local/Whisper fallback.
- Mock provider for cost-free UI and workflow testing.

The app core must consume normalized structures only. Azure-specific response shapes should stay inside adapters.

## Why Transcript-First

Most clip decisions for interviews and commentary depend on what was said, when it was said, who said it, and whether the selected moment is self-contained. Transcript-first processing provides:

- Evidence-grounded clip proposals.
- Timestamps that map directly to existing export start/end points.
- Provider portability.
- Lower cost benchmark loops compared with repeated full video understanding.
- Easier human review than opaque visual-only rankings.

Visual insights remain useful for scene breaks, keyframes, speaker changes, and contextual summaries, but should enrich transcript evidence rather than replace it.

## Why Human Review Is Mandatory

AI-selected clips can misread Arabic dialects, sensitive terminology, sarcasm, political context, religious references, or speaker intent. Human review must remain the gate before clips are added to the real project, exported, or scheduled for Telegram. Low-confidence candidates require review by design.

## Azure AI Video Indexer Findings

Sources checked:

- Azure AI Video Indexer API quickstart: https://learn.microsoft.com/en-us/azure/azure-video-indexer/video-indexer-use-apis
- Azure AI Video Indexer account types: https://learn.microsoft.com/en-us/azure/azure-video-indexer/accounts-overview
- Azure AI Video Indexer service limits: https://learn.microsoft.com/en-us/azure/azure-video-indexer/avi-support-matrix
- Azure AI Video Indexer language support: https://learn.microsoft.com/is-is/Azure/Azure-video-indexer/language-support
- Azure AI Video Indexer pricing: https://azure.microsoft.com/en-us/pricing/details/video-indexer/
- Prompt Content API overview: https://learn.microsoft.com/zh-tw/azure/azure-video-indexer/prompt-overview

Findings:

- Trial minutes: Microsoft sources describe up to 2,400 free API indexing minutes, while pricing pages also describe 10 hours website / 40 hours API trial. Treat this as a current account-plan detail that must be verified in the client's tenant.
- Trial API uncertainty: one API quickstart states paid account API usage and says trial account cannot use that API path, while account/pricing docs still mention trial API minutes. This is a blocking research uncertainty for any Phase B real Azure VI adapter.
- Upload API: supports URL-based upload and byte-array upload; URL/SAS is recommended for secure or larger files.
- Get insights: VI exposes indexed video insights after processing.
- Prompt Content API: available as a VI endpoint for creating prompt-ready content from a video index.
- Arabic support: Arabic Egypt `ar-EG` is listed as a supported source language with language identification and customization support.
- Limits: device upload limit is 2 GB; URL upload limit is 30 GB; most presets allow 6-hour media, Basic Audio allows 12 hours; API request limit is 10 requests/second and 120 requests/minute.
- Pricing: pay-as-you-go per input minute, split by audio analysis, video analysis, or both, with Basic/Standard/Advanced preset differences.

Risks:

- Trial API behavior may differ by portal, region, account type, or API generation.
- Visual insight quality may not offset dialect ASR risk.
- Azure-specific prompt content output can tempt tight coupling.
- Long-video upload requires external storage/SAS handling and privacy review.

## Azure Content Understanding Findings

Sources checked:

- Content Understanding overview: https://learn.microsoft.com/en-us/azure/ai-services/content-understanding/overview
- Prebuilt analyzers: https://learn.microsoft.com/en-us/azure/ai-services/content-understanding/concepts/analyzer-templates
- Service limits: https://learn.microsoft.com/en-us/azure/ai-services/content-understanding/service-limits
- Video solutions preview: https://learn.microsoft.com/en-us/azure/ai-services/computer-vision/use-case-dwell-time
- Audiovisual markdown: https://learn.microsoft.com/en-us/azure/ai-services/content-understanding/video/markdown
- Audiovisual elements: https://learn.microsoft.com/en-us/azure/ai-services/content-understanding/video/elements
- Pricing explainer: https://learn.microsoft.com/en-us/azure/ai-services/content-understanding/pricing-explainer

Findings:

- Video support exists through prebuilt video analyzers and custom analyzers.
- Video output can include transcripts, segment descriptions, scene/segment splitting, and keyframe URLs.
- Audiovisual analysis supports multilingual transcription and speaker diarization.
- Structured output is a first-class goal: analyzers can produce JSON matching a defined schema.
- Limits: Analyze API file reference supports up to 4 GB and up to 2 hours for video.
- Pricing: video uses a standard per-minute meter for frame extraction, shot detection, and speech-to-text transcription, with generative processing costs depending on contextualization and model use.
- Arabic support is plausible through multilingual transcription, but Arabic/Egyptian quality must be benchmarked. The available docs do not prove Egyptian dialect performance.

Risks:

- Video capability is still described as preview in some Microsoft pages.
- Pricing can combine video minutes and generative contextualization.
- Output shape is optimized for content extraction/RAG, not directly for VCutter clip candidates.
- Arabic dialect quality is unknown until tested.

## Arabic ASR Provider Findings

Sources checked:

- Munsit docs: https://docs.munsit.com/speech-to-text/get-started
- Munsit API quickstart: https://munsit.com/munsit/api-docs
- Munsit solutions: https://munsit.com/solutions
- NeuralSpace VoiceAI/pricing: https://www.neuralspace.ai/voiceai and https://www.neuralspace.ai/pricing
- IntellaVX: https://intella.me/products/intellaVX and https://intella.me/products/vx
- Deepgram Arabic: https://deepgram.com/product/speech-to-text/arabic
- Deepgram language support and pricing: https://developers.deepgram.com/docs/language and https://deepgram.com/pricing
- OpenAI speech-to-text docs for local/cloud fallback planning: https://platform.openai.com/docs/guides/speech-to-text

Findings:

- Munsit is Arabic-first, supports word-level timing, diarization, Arabic dialect/accent variation, mixed Arabic-English model, and files shorter than 60 minutes for transcription.
- NeuralSpace advertised strong Arabic/local-language support, word-level timestamps, diarization, and pay-as-you-go pricing, but its site currently announces service shutdown/unavailability. Treat it as not viable unless the vendor confirms active service.
- Intella claims Arabic dialect specialization, 25+ dialects, high reported accuracy, REST API integration, timestamps/SRT/bulk upload, and diarization up to 8 speakers. Pricing/API availability require vendor contact.
- Deepgram supports Arabic through `language=ar`, timestamps, punctuation, diarization, and standard API access. Egyptian dialect quality must be benchmarked.
- Whisper/local fallback is valuable for privacy and offline testing, but diarization and timestamp quality usually require extra tooling and local compute.

Arabic ASR risks:

- Vendor claims must be validated with Egyptian benchmark clips.
- Dialect quality may vary sharply between MSA, Egyptian, Gulf, and code-switching.
- Political/religious/special terminology can degrade transcription and downstream clip selection.
- Diarization often fails with overlapping speech or poor archive audio.
- Privacy posture differs: cloud ASR uploads sensitive media; local ASR avoids upload but adds hardware/support burden.

## LLM Clip Selection Findings

Sources checked:

- OpenAI Structured Outputs: https://platform.openai.com/docs/guides/structured-outputs
- OpenAI Responses API structured output reference: https://platform.openai.com/docs/api-reference/responses/create

Findings:

- Strict JSON-schema outputs are available from modern LLM APIs and are preferable to plain JSON mode.
- Schema conformance is necessary but not sufficient: VCutter must still validate timestamps, duration, overlaps, evidence grounding, and confidence rules locally.
- Clip selection must be evidence-based. Each candidate must cite transcript or visual evidence segments.
- Human review is mandatory before changing the production project.

## Privacy Implications

- Cloud providers require uploading source media or audio. That can expose client, speaker, and channel content.
- API keys must never be committed. Phase A stores no secrets.
- Benchmark media should be approved test content, not private client production content unless the client explicitly approves provider upload.
- Local/Whisper fallback reduces upload risk but shifts risk to local storage, GPU/CPU load, and model management.

## Decision Matrix

Scores use 1 low / 5 high. They are planning estimates until benchmarked.

| Provider | Arabic/Egyptian accuracy | Timestamp quality | Diarization | Cost predictability | Privacy | File-size support | API stability | Integration difficulty | Talking-head fit | Visual scene fit |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Azure AI Video Indexer | 3 | 4 | 4 | 3 | 2 | 5 | 3 | 3 | 3 | 5 |
| Azure Content Understanding | 3 | 4 | 4 | 2 | 2 | 4 | 3 | 4 | 4 | 4 |
| Arabic ASR Specialist + LLM | 5 | 4 | 3 | 3 | 2 | 3 | 3 | 4 | 5 | 2 |
| Local/Whisper fallback | 3 | 3 | 2 | 4 | 5 | 3 | 4 | 4 | 3 | 1 |
| Mock provider | 1 | 1 | 1 | 5 | 5 | 5 | 5 | 1 | 5 for UI | 1 |

## Recommended Next Phase

Phase B should implement:

1. Mock Provider adapter.
2. Local normalized job/result storage for analysis output only.
3. Review-only AI candidate UI behind an isolated route or lab flag.
4. No export/Telegram integration from AI until human approval is implemented.
5. Benchmark harness that can run the same 5-10 Egyptian/Arabic samples across providers.

Provider implementation order:

1. Mock Provider for workflow/UI/testing.
2. Arabic ASR Specialist + LLM after benchmark media is selected.
3. Azure AI Video Indexer as optional visual-insight provider.
4. Azure Content Understanding as optional structured-extraction provider if its video output proves useful.

## Phase B2 Update: Speechmatics

Speechmatics Batch Speech-to-Text is the first real Arabic transcription benchmark adapter. It is used only inside VCutter AI Lab and the benchmark runner.

Operational notes:

- Authentication uses `Authorization: Bearer API_KEY`.
- Batch jobs must be created, polled, and fetched from the same SaaS region.
- Default region is EU1, with US1 and AU1 selectable.
- Default language is `ar`.
- Output is fetched as `json-v2`.
- Audio/video is uploaded to Speechmatics cloud for processing.
- Pricing and free minutes must be verified from the user's Speechmatics account.
- Azure remains optional for video insights.
- OpenAI remains available as a smoke-test and fallback transcription provider.

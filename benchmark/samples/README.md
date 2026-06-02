# Benchmark Samples

This folder stores public sample metadata only. Do not commit real video files, private transcripts, or customer/channel content.

Use `sample-manifest.example.json` as the template for local benchmark runs. The `localVideoPath` field should point to a local file outside Git or inside an ignored folder such as:

```text
benchmark/samples/videos/
benchmark/samples/private/
```

Reference transcripts can contain sensitive spoken content. Keep private transcripts outside Git unless they are synthetic and safe to share.

Recommended sample pack:

- 5-10 Arabic/Egyptian videos
- 5-10 minutes per video
- Presenter-only speech
- Guest interview speech
- Religious or specialized terminology if relevant
- Noisy or compressed audio
- Overlapping speech
- Intro/outro segment

At least 2-3 samples should have manually corrected reference transcripts for WER/CER scoring.

# VCutter AI Clip Selection Schema

Status: Phase A schema design only. No production LLM integration exists yet.

## Candidate JSON Shape

```json
{
  "type": "object",
  "additionalProperties": false,
  "required": [
    "sourceVideoId",
    "startMs",
    "endMs",
    "title",
    "caption",
    "reason",
    "confidence",
    "evidence",
    "publishEnabled",
    "scheduledAt"
  ],
  "properties": {
    "sourceVideoId": { "type": "string", "minLength": 1 },
    "startMs": { "type": "integer", "minimum": 0 },
    "endMs": { "type": "integer", "minimum": 1 },
    "title": { "type": "string", "minLength": 1, "maxLength": 120 },
    "caption": { "type": "string", "minLength": 1, "maxLength": 1024 },
    "reason": { "type": "string", "minLength": 1, "maxLength": 2000 },
    "confidence": { "type": "number", "minimum": 0, "maximum": 1 },
    "evidence": {
      "type": "array",
      "minItems": 1,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": ["type", "startMs", "endMs", "text", "source"],
        "properties": {
          "type": {
            "type": "string",
            "enum": ["transcript", "speaker", "scene", "shot", "keyframe", "provider-summary"]
          },
          "startMs": { "type": "integer", "minimum": 0 },
          "endMs": { "type": "integer", "minimum": 1 },
          "text": { "type": "string", "minLength": 1 },
          "source": { "type": "string", "minLength": 1 }
        }
      }
    },
    "publishEnabled": { "type": "boolean" },
    "scheduledAt": {
      "anyOf": [
        { "type": "string", "format": "date-time" },
        { "type": "null" }
      ]
    }
  }
}
```

## Validation Rules

Run local validation after LLM structured output validation:

- `startMs < endMs`.
- Both times are inside the source video duration.
- Candidate duration respects Prompt Profile minimum and maximum duration.
- `confidence` is between 0 and 1.
- `caption` must be grounded in evidence.
- Evidence time ranges must overlap or closely support the candidate time range.
- No duplicate clips.
- No overlapping clips unless each overlap has a distinct reason.
- Low-confidence clips must require human review.
- Sensitive-topic clips require conservative confidence and exact evidence.
- `publishEnabled` from AI is only a suggestion until approved by a human.
- `scheduledAt` from AI is only a suggestion until approved by a human.

## Evidence Requirements

Each candidate must contain at least one evidence item. Transcript evidence is preferred. Visual evidence can supplement transcript evidence but should not be the sole basis for speech-heavy clip selection unless the Prompt Profile explicitly asks for visual moments.

Evidence item fields:

- `type`: source kind.
- `startMs`: evidence start time.
- `endMs`: evidence end time.
- `text`: quoted or summarized evidence.
- `source`: normalized provider/source reference.

## Human Review Gate

AI candidates are proposed clips, not project clips. The user must approve before VCutter creates real clips, exports media, or schedules Telegram publishing.

Review states:

- `pending_review`
- `approved`
- `rejected`
- `edited`

Only `approved` or `edited` candidates can be converted into manual VCutter clips in a later phase.

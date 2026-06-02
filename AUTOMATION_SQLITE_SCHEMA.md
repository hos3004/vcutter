# VCutter Automation SQLite Schema

Status: Phase C0 schema foundation. This creates the SQLite schema file for future automation, but it does not start folder watching, auto-cutting, runtime database initialization, or Telegram publishing.

## Automation Flow

```mermaid
flowchart TD
  A["Manual trigger / folder watch"] --> B["source_videos"]
  B --> C["automation_jobs"]
  C --> D["provider_runs: Speechmatics"]
  D --> E["transcripts"]
  E --> F["transcript_segments"]
  F --> G["LLM clip planner"]
  G --> H["clip_candidates"]
  H --> I["render_jobs"]
  I --> J["telegram_schedules: backup channel"]
  J --> K["telegram_publications"]
  K --> L["Human forwards approved clips"]
  L --> M["training_clips feedback"]
```

## Database Location

Planned runtime database location:

```text
<app-data>/automation/automation.sqlite
```

Runtime SQLite initialization is deferred to avoid antivirus false positives from native SQLite build artifacts. The committed schema is:

```text
database/automation_schema_v1.sql
```

## Core Tables

| Table | Purpose |
|---|---|
| `automation_settings` | Global trigger mode, watch folder, backup/official channels, publish interval, review mode |
| `program_profiles` | One record per recurring program/show |
| `program_sections` | Fixed sections inside each program, ordered with approximate time ranges and cue phrases |
| `training_episodes` | Historical episodes used as examples |
| `training_clips` | Human-approved or rejected clips used as the golden dataset |
| `source_videos` | New files detected manually or by folder watcher |
| `automation_jobs` | State machine record for each source video |
| `provider_runs` | Speechmatics or future provider job metadata |
| `transcripts` | Full normalized transcript per source video |
| `transcript_segments` | Timestamped transcript segments and speaker labels |
| `clip_candidates` | LLM-proposed clips after schema validation |
| `render_jobs` | FFmpeg render tasks for approved candidates |
| `telegram_schedules` | Backup or official channel schedule records |
| `telegram_publications` | Published Telegram message records and forward tracking |
| `automation_logs` | Structured logs for audit and recovery |

## Program Profile Model

`program_profiles` stores the stable identity and rules for each recurring program:

- `name`
- `source_label`
- `expected_episode_cadence`
- `default_language`
- `backup_channel_id`
- `official_channel_id`
- `llm_profile_json`
- `active`

`program_sections` stores the fixed daily structure:

- section name
- order in episode
- approximate start/end time
- cue phrases
- whether the section is required

## Golden Dataset

Historical learning data is split into:

- `training_episodes`: the known episode.
- `training_clips`: correct or rejected segments from that episode.

The LLM clip planner should later retrieve approved examples from the same `program_profile_id` and prefer clips similar to previously forwarded/approved items.

## Job State Machine

Recommended `automation_jobs.status` values:

```text
detected
registered
probing
audio_extracting
audio_ready
transcribing
transcribed
llm_analyzing
clips_planned
waiting_review
approved
rendering
rendered
scheduled
publishing
published
failed
```

## Backup Channel Review

The default review mode is `backup_channel_forward`:

1. Rendered clips are scheduled to the backup channel.
2. A human forwards approved clips to the official channel.
3. Forwarded clips can be recorded in `telegram_publications`.
4. Forwarded/approved clips become additional `training_clips` examples.

This keeps production publishing under human control while still allowing automation to prepare and publish to a safe review channel.

## Phase C0 Scope

Implemented:

- SQLite schema file.
- AI Lab schema preview panel.
- Automation flow documentation.

Not implemented yet:

- Runtime SQLite initialization.
- Folder watcher.
- Automatic source video registration.
- Audio extraction automation.
- LLM clip planning.
- Automated rendering from candidates.
- Automated Telegram publishing.

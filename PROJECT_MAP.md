# VCutter - Technical Plan

## [TECH_STACK]

| Technology | Version | Reason |
|---|---|---|
| **Tauri CLI** | 2.11.2 | Latest stable, small binaries, secure IPC, native sidecar support for FFmpeg |
| **Tauri Core** (Rust) | 2.11.2 | Matches CLI, stable Rust bindings |
| **@tauri-apps/api** | 2.11.0 | Matches Tauri core, typed IPC commands |
| **@tauri-apps/plugin-store** | 2.2.0 | Persistent key-value project storage (no SQLite overhead) |
| **@tauri-apps/plugin-dialog** | 2.2.1 | Native file picker for video/logo/intro/outro import |
| **@tauri-apps/plugin-shell** | 2.2.0 | FFmpeg/FFprobe sidecar execution with allowlist |
| **@tauri-apps/plugin-log** | 2.3.0 | Structured logging bridge |
| **React** | 19.2.6 | Latest stable, concurrent rendering, widely supported |
| **TypeScript** | 6.0.3 | Latest stable, bridge to TS 7.0 |
| **Vite** | 8.0.14 | Latest stable, fast HMR, native ESM, Tauri plugin support |
| **Rust** | 1.96.0 | Latest stable toolchain (2026-05-28) |
| **FFmpeg/FFprobe** | 7.x (from PATH) | Hardware-accelerated encoding, cross-platform |
| **Node.js** | 20.19+ or 22.12+ | Minimum required by Vite 8.x |

**Pinned versions rationale:** Exact patch versions are pinned for reproducibility. React 19.2.6, TypeScript 6.0.3, Vite 8.0.14, Tauri 2.11.2, and Rust 1.96.0 are the latest stable releases as of June 2026. Node.js 20.19+ or 22.12+ is required by Vite 8.x per official compatibility matrix.

**No SQLite.** Project data is a single JSON file via `@tauri-apps/plugin-store`. This is sufficient for one client, one project at a time, with simple save/load.

---

## [SYSTEM_FLOW]

```
User opens app
    |
    v
[Welcome Screen] ----> [Import Source Video(s)]
    |                       |
    |               Native file picker (.mp4, .mov, .avi, .mkv)
    |                       |
    |                       v
    |              FFprobe reads metadata (duration, resolution, fps, codec)
    |                       |
    |                       v
    |              Video Preview (HTML5 <video> element)
    |              Add more videos via Source Video List sidebar
    |
    v
[Clip Editor View]
    |-- Source Video List (left sidebar): add/switch/remove source videos
    |-- Clip List (right sidebar): create, rename, delete clips per source
    |-- Each clip: In point, Out point, Name, Publish toggle, Caption, Schedule time
    |-- Preview shows selected clip range (video scrubber)
    |-- Logo overlay toggle + PNG import
    |-- Text overlay toggle + text input
    |-- Intro video optional import
    |-- Outro video optional import
    |-- Batch caption template: apply {clipName}, {date}, {time} to all clips
    |-- Process All: sequential export across all sources + Telegram queue
    |
    v
[Export Panel]
    |-- Source video selector (when multiple sources)
    |-- Select all clips / individual clips
    |-- Output folder picker
    |-- Export button
    |-- Per-clip progress bar (0-100%)
    |-- Status: Queued / Exporting / Done / Error
    |-- Add to Telegram Queue button (for completed exports)
    |
    v
[Export Pipeline (Rust)]
    |-- For each clip:
    |     1. Extract segment (-ss / -to)
    |     2. Apply logo overlay (if enabled)
    |     3. Apply text overlay (if enabled)
    |     4. Concat intro + clip + outro (if provided)
    |     5. Encode to MP4 (HW accel or libx264 fallback)
    |     6. Emit progress events to frontend
    |
    v
[Batch Production (Process All)]
    |-- For each source video, for each clip:
    |     1. Export via FFmpeg (same pipeline as above)
    |     2. If clip.publishEnabled, add to Telegram queue with clip.caption + clip.scheduledAt
    |     3. Show progress overlay (completed / total)
    |     4. On completion: save queue + save project
    |     5. If app closes mid-batch, show interrupted state on next launch
    |
    v
[Done] -- Output folder opens automatically (optional)
    |
    v
[Telegram Publish]
    |-- Settings: Bot token, Chat ID, caption template, silent/protect
    |-- Test connection (validate bot + chat)
    |-- Queue management: add exported clips, schedule, edit caption
    |-- Batch scheduling: set start time + interval for multiple clips
    |-- Scheduler polls every 30s, uploads due items via Bot API
    |-- Missed items on next launch: Publish Now / Reschedule / Skip
    |-- 50 MB file size limit enforced (blocked_too_large status)
```

---

## [UI_DESIGN_SYSTEM]

### Overview
Full design system documented in [DESIGN.md](./DESIGN.md). Light professional theme replacing the previous dark theme. Implemented via CSS custom properties in `src/styles/global.css`.

### Color Palette
| Token | Value | Usage |
|---|---|---|
| `--bg-app` | `#f4f5f7` | Main app background |
| `--bg-card` | `#ffffff` | Card/surface backgrounds |
| `--primary` | `#4f6ef7` | Blue-indigo primary accent |
| `--primary-hover` | `#3b5ae0` | Primary hover state |
| `--primary-soft` | `#eef1ff` | Primary soft background (active nav, selected) |
| `--text-primary` | `#1a1d23` | Primary text color |
| `--text-secondary` | `#5f6775` | Secondary/muted text |
| `--border` | `#d0d5dd` | Default border color |
| `--success` | `#16a34a` | Success/green status |
| `--danger` | `#dc2626` | Danger/error (destructive actions only) |

### Key Design Decisions
- Light theme only: old `[data-theme="light"]` block removed
- No Tailwind, shadcn, or large component libraries
- CSS custom properties for all design tokens
- WCAG AA contrast ratios targeted
- Generous padding (16–24px) and spacing (8–16px)
- Rounded corners: 6px for cards/panels, 4px for inputs/buttons
- Subtle shadows (`0 1px 2px rgba(0,0,0,0.05)` to `0 4px 16px rgba(0,0,0,0.1)`)
- Navigation: horizontal top bar with active state using `--primary-soft` + `--primary`
- Three-column editor layout: SourceVideoList (left) | Preview + Controls (center) | ClipList (right)
- Import panel: centered card with large icon, title, description, supported formats badge

---

## [ARCHITECTURE]

### Directory Structure

```
vcutter/
├── src-tauri/
│   ├── Cargo.toml
│   ├── tauri.conf.json
│   ├── capabilities/
│   │   └── default.json          # shell, dialog, store, asset protocol permissions
│   ├── icons/
│   └── src/
│       ├── main.rs               # Tauri entry, plugin registration
│       └── lib.rs                # All command handlers (ffprobe, ffmpeg, export, project)
├── src/
│   ├── main.tsx                  # React entry
│   ├── App.tsx                   # Root layout, view router with ProjectProvider
│   ├── types.ts                  # Shared TypeScript types (includes SourceVideo, BatchState)
│   ├── commands/
│   │   ├── project.ts            # invoke('save_project'), invoke('load_project')
│   │   ├── video.ts              # invoke('probe_video'), invoke('get_hw_accel')
│   │   ├── export.ts             # invoke('export_clip'), invoke('export_all'), invoke('open_folder')
│   │   └── telegram.ts           # invoke wrappers for all Telegram commands
│   ├── store/
│   │   ├── projectStore.tsx       # React context: sourceVideos[], clip publish fields, batch state, auto-save
│   │   └── telegramStore.tsx      # React context: Telegram settings, queue, scheduler
│   ├── views/
│   │   ├── WelcomeView.tsx       # Import source video(s) with file dialog + ffprobe
│   │   ├── ClipEditorView.tsx    # Main editor: source list, preview, clip list, batch progress, process-all
│   │   ├── ExportView.tsx        # Export panel with clip selection, progress, output folder, Telegram queue add
│   │   └── TelegramView.tsx      # Telegram settings, queue management, missed items, batch scheduling
│   ├── components/
│   │   ├── VideoPlayer.tsx       # HTML5 <video> wrapper with controls, markers, seek
│   │   ├── SourceVideoList.tsx   # Left sidebar: list of source videos with add/switch/remove
│   │   ├── ClipList.tsx          # Sidebar: list of clips with add button, caption template batch tool
│   │   ├── ClipItem.tsx          # Single clip row: name, in/out, publish toggle, caption, schedule, export status
│   │   ├── TimeInput.tsx         # HH:MM:SS.mmm input component
│   │   ├── OverlayPanel.tsx      # Logo + text overlay + intro/outro settings
│   │   ├── ExportProgress.tsx    # Per-clip progress bar, status, open folder
│   │   └── FilePicker.tsx        # Reusable native file picker wrapper
│   └── utils/
│       ├── time.ts               # Time formatting/conversion helpers
│       └── platform.ts           # Platform detection helpers
├── package.json
├── tsconfig.json
├── vite.config.ts
└── PROJECT_MAP.md
```

### Rust Backend Commands

| Command | Input | Output | Description |
|---|---|---|---|
| `probe_video` | `path: String` | `VideoInfo { duration, width, height, fps, codec, audio_codec }` | Calls FFprobe, parses JSON |
| `get_hw_accel` | none | `HwAccelInfo { available }` | Returns detected HW encoder (nvenc/videotoolbox/none) |
| `save_project` | `path, data: ProjectData` | `()` | Writes JSON to file |
| `load_project` | `path: String` | `ProjectData` | Reads JSON from file |
| `export_clip` | `ClipExportOptions + Channel` | `()` | Runs FFmpeg for single clip, emits progress via Channel |
| `export_all` | `Vec<ClipExportOptions> + Channel` | `()` | Queues all clips, sequential export, continues on error |
| `open_folder` | `path: String` | `()` | Opens output folder in OS file manager |
| `validate_telegram_bot` | `bot_token, chat_id: String` | `String (chat info)` | Validates bot token + chat ID via getChat API |
| `send_telegram_video` | `bot_token, chat_id, file_path, caption, options` | `String (message_id)` | Uploads video via Telegram Bot API with multipart |
| `get_telegram_file_size` | `file_path: String` | `u64` | Returns file size in bytes (used for 50 MB check) |
| `save_telegram_settings` | `settings: TelegramSettings` | `()` | Saves Telegram config to JSON in app data dir |
| `load_telegram_settings` | none | `TelegramSettings` | Loads Telegram config from JSON in app data dir |
| `save_telegram_queue` | `queue: Vec<QueueItem>` | `()` | Saves queue to JSON in app data dir |
| `load_telegram_queue` | none | `Vec<QueueItem>` | Loads queue from JSON in app data dir |

### FFmpeg Pipeline (per clip)

```
Input: source_video.mp4, clip { in, out, logo?, text?, intro?, outro? }

Step 1: Extract segment
  ffmpeg -ss {in} -i source.mp4 -to {duration} -c copy segment.mp4

Step 2: Build filter complex (if logo or text enabled)
  - Logo: [0:v][1:v]overlay=x:y
  - Text: drawtext=text='{text}':fontsize={size}:fontcolor={color}:x=10:y=10

Step 3: Concat intro/outro (if provided)
  - Create concat file list
  - ffmpeg -f concat -i list.txt -c copy concat.mp4

Step 4: Final encode with HW acceleration
  Windows: -c:v h264_nvenc -preset medium -cq 23
  macOS:   -c:v h264_videotoolbox -allow_sw 1 -quality 70
  Fallback: -c:v libx264 -preset medium -crf 23

Step 5: Emit progress via Tauri Channel
  Parse FFmpeg stderr "time=XX" line, calculate percentage
```

### Hardware Acceleration Detection

Rust side on startup:
- Tests `ffmpeg -hide_banner -encoders` output for `nvenc` or `videotoolbox`
- Result stored in `AppState`, read by frontend via `get_hw_accel` command
- Detected at app startup, cached for lifetime

### Project Auto-Save

- Auto-saves to JSON file 2 seconds after last change (debounced)
- Saves: source video path, clip list, logo/text config, intro/outro paths, output path
- All media files stored as absolute paths (user-provided)
- Manual save before export via `saveProject` command

### Export Progress Handling

```
Frontend                          Rust (export_clip / export_all)
   |                                   |
   |-- invoke('export_all', opts) -->  |
   |                                   |-- for each clip:
   |                                   |     1. extract segment (0-20%)
   |                                   |     2. apply filters (20-45%)
   |                                   |     3. concat intro/outro (45-65%)
   |                                   |     4. final encode (65-100%)
   |                                   |        parse stderr time= line
   |                                   |        Channel.send(ExportProgress { clipId, progress })
   |   <-- onmessage callback -------- |
   |   [update UI progress bar]        |
   |                                   |-- Channel.send(ExportProgress { clipId, status:"done" })
   |                                   |-- on error: Channel.send(ExportProgress { clipId, status:"error", error })
```

### Error Handling Strategy

| Layer | Approach |
|---|---|
| **FFprobe** | Parse exit code; surface "invalid file" / "ffprobe not found" messages |
| **FFmpeg** | Capture stderr; on non-zero exit, send structured error with FFmpeg output |
| **File I/O** | Check file existence before operations; meaningful "file not found" errors |
| **Export** | Continue batch on individual clip failure; mark clip as "Error" with reason |
| **Project save** | Try-catch on save/load; auto-recover from corrupted JSON (reset to empty) |
| **Frontend** | Error messages in UI; graceful degradation, no crash |

---

## [DATA_MODEL]

### Project Data Structure (JSON)
Stored via `@tauri-apps/plugin-store` as a single JSON file.

```json
{
  "source_videos": [{
    "video": {
      "path": "C:/videos/input.mp4",
      "duration": 120.5,
      "width": 1920,
      "height": 1080,
      "fps": 30.0,
      "codec": "h264",
      "audio_codec": "aac"
    },
    "clips": [{
      "id": "clip_abc123",
      "name": "Intro",
      "in_point": 0.0,
      "out_point": 15.0,
      "publish_enabled": true,
      "caption": "{clipName} - {date}",
      "scheduled_at": "2026-06-02T14:00:00.000Z",
      "export_status": "none",
      "exported_file_path": "",
      "telegram_queue_item_id": ""
    }]
  }],
  "overlay": {
    "logo_enabled": false,
    "logo_path": "",
    "text_enabled": false,
    "text": "",
    "font_size": 24,
    "font_color": "white"
  },
  "intro_path": "",
  "outro_path": "",
  "output_path": "C:/exports"
}
```

### Rust Backend Types (`src-tauri/src/lib.rs`)

| Struct | Fields | Notes |
|---|---|---|
| `VideoInfo` | path, duration, width, height, fps, codec, audio_codec | From ffprobe |
| `SourceVideo` | video: VideoInfo, clips: Vec\<Clip\> | Wraps a source + its clips |
| `Clip` | id, name, in_point, out_point, publish_enabled, caption, scheduled_at, export_status, exported_file_path, telegram_queue_item_id | All new fields `#[serde(default)]` for backward compat |
| `ProjectData` | source_videos, overlay, intro_path, outro_path, output_path | `source_videos: Vec<SourceVideo>` with `#[serde(default)]` |
| `ExportRequest` | clip_id, source_path, start_time, end_time, output_path, overlay fields, intro_path, outro_path | Per-clip export options |
| `ExportProgress` | clip_id, status, progress, error, output_path | Emitted via Tauri Channel |

### Frontend Types (`src/types.ts`)

| Interface | Fields |
|---|---|
| `VideoInfo` | path, duration, width, height, fps, codec, audioCodec |
| `SourceVideo` | video: VideoInfo, clips: Clip[] |
| `Clip` | id, name, inPoint, outPoint, publishEnabled, caption, scheduledAt, exportStatus, exportedFilePath, telegramQueueItemId |
| `OverlaySettings` | logoEnabled, logoPath, textEnabled, text, fontSize, fontColor |
| `ProjectData` | sourceVideos, overlay, introPath, outroPath, outputPath |
| `BatchState` | isRunning, currentSourceIndex, currentClipIndex, totalClips, completedClips, statuses, interrupted |
| `ExportStatus` | clipId, status, progress, error, outputPath |

### Backward-Compatibility Layer
On `load_project` in Rust: if `source_videos` is empty but legacy single-`source_video` + `clips` exist, wrap them into a single-element `source_videos` array. Frontend `loadFromProject` in `projectStore.tsx` handles the same case. Migration is one-way (always saves new format).

### Telegram Data Model
Current queue records persist `clip_id`, `source_name`, `source_path`, and
`duration` in addition to the original queue fields. These fields are used for
duplicate prevention and caption placeholder replacement. Bot tokens are masked
in UI/logs but stored locally in plaintext JSON.

- **Settings:** `{ bot_token, chat_id, enabled, caption_template, silent, protect_content }` — stored in `app_data_dir/telegram_settings.json`
- **Queue:** `[{ id, clip_name, file_path, file_size, caption, scheduled_time, status, error }]` — stored in `app_data_dir/telegram_queue.json`

---

## [EXPORT_PIPELINE]

### Pipeline Steps (per clip)
```
1. Extract segment: ffmpeg -ss {in} -i source.mp4 -to {duration} -c copy
2. Apply filters: logo overlay (if enabled) + drawtext (if enabled)
3. Concat intro + clip + outro (if intro/outro provided)
4. Final encode: HW accel (nvenc/videotoolbox) or libx264 fallback
5. Emit progress via Tauri Channel (parse stderr time= lines)
```

### Hardware Acceleration Detection
On startup, Rust tests `ffmpeg -hide_banner -encoders` for `nvenc` or `videotoolbox` strings. Result cached in `AppState` for the app lifetime.

### Error Handling
- Non-zero FFmpeg exit → structured error with stderr output
- File existence checked before operations
- Batch export continues on individual clip failure (marks as "error", proceeds to next)
- Project save/load has try-catch with auto-recovery on corrupted JSON

---

## [ORPHANS & PENDING]

- [x] Milestone 1: App shell opens (React UI, Tauri backend, dark theme)
- [x] Milestone 2: Video import with FFprobe analysis (file picker + metadata)
- [x] Milestone 3: Video preview + clip creation (4+ clips, HTML5 player, markers)
- [x] Milestone 4: Logo PNG, text overlay, intro video, outro video settings
- [x] Milestone 5: FFmpeg export pipeline with batch, progress, HW accel, libx264 fallback
- [x] Milestone 6: Project save/load with auto-save
- [x] Milestone 7: Professional UX polish (error messages, info bar, HW status, progress)
- [x] Milestone 8: Packaging and deployment documentation (see DEPLOY.md)
- [x] Milestone 9: Telegram Scheduled Publishing (Bot API, queue, scheduler, missed items, 50 MB limit)
- [x] Milestone 10: Batch Production & Telegram Scheduling Workflow (multi-video workspace, clip-level publish fields, batch scheduling tools, "Process All" button with sequential export + Telegram queue integration, interrupted batch handling, backward-compatible data model upgrade)
- [x] Milestone 11: Full Light-Themed UI Redesign (see DESIGN.md for complete design system documentation; clean light theme replacing old dark theme)

### Design System
A complete design system is documented in [DESIGN.md](./DESIGN.md). Key tokens: `--bg-app: #f4f5f7`, `--primary: #4f6ef7` (blue-indigo), `--danger: #dc2626` (coral/rose for destructive only). The old dark theme (`--bg-primary: #1a1a2e`, `--accent: #e94560`) has been fully replaced. See `src/styles/global.css` for all CSS custom properties.

---

## [MILESTONES]

| # | Milestone | Status |
|---|---|---|
| 1 | App shell opens (React UI, Tauri backend, light theme) | ✅ Complete |
| 2 | Video import with FFprobe analysis | ✅ Complete |
| 3 | Video preview + clip creation (4+ clips, HTML5 player, markers) | ✅ Complete |
| 4 | Logo PNG, text overlay, intro video, outro video settings | ✅ Complete |
| 5 | FFmpeg export pipeline with batch, progress, HW accel, libx264 fallback | ✅ Complete |
| 6 | Project save/load with auto-save | ✅ Complete |
| 7 | Professional UX polish (error messages, info bar, HW status, progress) | ✅ Complete |
| 8 | Packaging and deployment documentation (see DEPLOY.md) | ✅ Complete |
| 9 | Telegram Scheduled Publishing (Bot API, queue, scheduler, missed items, 50 MB limit) | ✅ Complete |
| 10 | Batch Production & Telegram Scheduling Workflow (multi-video, clip publish fields, Process All, batch scheduling) | ✅ Complete |
| 11 | Full Light-Themed UI Redesign (clean light theme, DESIGN.md, design token system) | ✅ Complete |

### Build Note
On Windows, Rust compilation requires MSVC environment. Run builds from:

1. **"x64 Native Tools Command Prompt for VS 2022"** (Start Menu shortcut)
2. **Or initialize manually:**
   ```cmd
   call "C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvarsall.bat" x64
   cd D:\path\to\vcutter
   npx tauri build
   ```

### Windows Console Fix (2026-06-02)
FFmpeg and FFprobe child processes are now spawned with `CREATE_NO_WINDOW` (`0x08000000`) via the `CommandExt::creation_flags` API. This prevents a terminal/console window from flashing during:

- Video import (ffprobe metadata analysis)
- Hardware acceleration detection (ffmpeg -encoders)
- Export pipeline (segment extraction, filter application, concat, final encode)

The `open_folder` command (which intentionally opens Explorer) is unaffected.
`main.rs` already has `#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]` for release builds.

### Release Verification (2026-06-02)
Current blocker-fix verification must be rerun. Do not treat this build as
client-ready until `npx tsc --noEmit`, `npx vite build`, `cargo check`,
`npx tauri build`, and the manual smoke test pass. On Windows, Rust/Tauri
verification requires an initialized MSVC x64 environment.

| Check | Result |
|---|---|
| `npx tsc -b` | ✅ Pass |
| `npx vite build` | ✅ Pass (230 KB JS, 13 KB CSS) |
| `cargo check` | ✅ Pass (release profile) |
| `npx tauri build` | ✅ Pass (MSI + NSIS produced) |
| Manual smoke test | ⏳ Pending (see SMOKE_TEST.md) |

### Limitations
- FFmpeg/FFprobe must be installed and available in PATH (not bundled as sidecar yet)
- Font file for text overlay uses FFmpeg default font (no custom font selection)
- No multi-track timeline
- No transitions/effects library
- No preview timeline waveform visualization
- No undo/redo for clip edits
- Telegram Bot API 50 MB file size limit; larger videos are blocked with a warning (`blocked_too_large` status)
- Video is loaded entirely into memory for multipart upload (no streaming from disk)
- Scheduler runs only while app is open; missed items are detected on next launch
- Batch "Process All" does not auto-resume interrupted batches; user must review and re-run manually
- Sequential rendering (one clip at a time) to avoid CPU/GPU overload — no parallel FFmpeg processes
- Export clip progress is estimated (based on FFmpeg stderr time= lines) and may not be linear
- Old single-video projects are migrated on load but saved in new multi-video format (one-way migration)

---

## [TELEGRAM_PUBLISHER]

### Architecture

```
Frontend (TelegramView.tsx)               Rust Backend (lib.rs)
       |                                        |
       |-- validate_telegram_bot(token, chat)-->|  POST /bot{token}/getChat
       |   <--String (chat title)-------------- |  Parse JSON response
       |                                        |
       |-- send_telegram_video(...) ----------->|  POST /bot{token}/sendVideo
       |   <--String (message_id)-------------  |  Multipart form (video bytes, caption, parse_mode=HTML)
       |                                        |
       |-- get_telegram_file_size(path) ------->|  tokio::fs::metadata
       |   <--u64 (bytes)---------------------  |  50 MB check (block before upload)
       |                                        |
       |-- save/load_telegram_settings -------->|  JSON file in app_data_dir/telegram_settings.json
       |-- save/load_telegram_queue ----------->|  JSON file in app_data_dir/telegram_queue.json
```

### Token Security
- Bot token is masked in UI (first 4 + last 4 characters)
- Full token is never logged by Rust backend
- Token stored locally in JSON file (same as project data)

### Queue States
| State | Meaning |
|---|---|
| `pending` | Awaiting scheduled time |
| `waiting` | Ready for upload (time reached, in queue) |
| `uploading` | Upload in progress (set by scheduler) |
| `published` | Successfully uploaded to Telegram |
| `failed` | Upload failed (retryable) |
| `missed` | Scheduled while app was closed |
| `blocked_too_large` | File > 50 MB, not attempted |
| `skipped` | User skipped the item |

### Caption Template
Current supported placeholders include `{clipName}`, `{date}`, `{time}`,
`{duration}`, `{fileName}`, and `{sourceName}`.

Supports placeholders replaced at publish time:
- `{clipName}` — clip name/id
- `{date}` — current date
- `{time}` — current time
- `{duration}` — video duration
- `{fileName}` — output file name

### Scheduler
- Polls every 30 seconds via `setInterval`
- Checks for items with `scheduledTime <= now` and `status === "pending"`
- Marks them as `uploading`, calls `send_telegram_video`, updates status to `published` or `failed`
- On app load: loads queue, marks items with `scheduledTime <= now` as `missed`

### Dependencies
- `reqwest` (Rust): HTTP client with multipart support for Telegram API calls
- `tokio` (Rust): Async runtime for HTTP requests and file I/O

---

## [BATCH_PRODUCTION_WORKFLOW]

### Data Model Migration

Old format (pre-Milestone 10):
```json
{
  "source_video": { "path": "...", "duration": 120.0, ... },
  "clips": [{ "id": "c1", "name": "Clip 1", "in_point": 0.0, "out_point": 30.0 }],
  "overlay": { ... },
  "intro_path": "",
  "outro_path": "",
  "output_path": ""
}
```

New format (Milestone 10):
```json
{
  "source_videos": [{
    "video": { "path": "...", "duration": 120.0, ... },
    "clips": [{
      "id": "c1", "name": "Clip 1",
      "in_point": 0.0, "out_point": 30.0,
      "publish_enabled": false,
      "caption": "",
      "scheduled_at": "",
      "export_status": "none",
      "exported_file_path": "",
      "telegram_queue_item_id": ""
    }]
  }],
  "overlay": { ... },
  "intro_path": "",
  "outro_path": "",
  "output_path": ""
}
```

**Backward compatibility:** On load, if `source_videos` is empty but `source_video` exists, Rust backend wraps the old fields into a single `SourceVideo`. Frontend also handles the same case in `loadFromProject`.

### Clip Extended Fields

| Field | Type | Default | Purpose |
|---|---|---|---|
| `publish_enabled` | `boolean` | `false` | Whether to publish to Telegram after Process All export |
| `caption` | `string` | `""` | Custom caption (blank = use template from Telegram settings) |
| `scheduled_at` | `string` (ISO) | `""` | Scheduled publish time (empty = publish immediately) |
| `export_status` | `"none" \| "pending" \| "exporting" \| "done" \| "error"` | `"none"` | Current export status in batch |
| `exported_file_path` | `string` | `""` | Path to exported file after batch export |
| `telegram_queue_item_id` | `string` | `""` | ID of the Telegram queue item (if added via batch) |

### Batch State

```typescript
interface BatchState {
  isRunning: boolean;
  currentSourceIndex: number;
  currentClipIndex: number;
  totalClips: number;
  completedClips: number;
  statuses: Record<string, ExportStatus>;
  interrupted: boolean;
}
```

Persisted in project store (in-memory only, not saved to JSON). On next launch, `interrupted` flag is lost (intentional — no auto-resume).

### Process All Flow

```
1. User clicks "Process All" in editor sidebar
2. Collect all clips from all source videos
3. Set batchState.isRunning = true
4. For each (sourceVideo, clip):
   a. Export via FFmpeg (single clip)
   b. On done: update clip.exportStatus = "done", clip.exportedFilePath = outputPath
   c. If clip.publishEnabled:
      - Add to Telegram queue with clip.caption (or template) and clip.scheduledAt
      - Set clip.telegramQueueItemId
   d. Update batch progress overlay
5. On completion: set batchState.isRunning = false
6. Save queue + save project
```

### Batch Tools in ClipList

**Caption Template:** Apply a template string (with `{clipName}`, `{date}`, `{time}` placeholders) to all clips' caption fields in the current source.

### UI Components

| Component | Location | Purpose |
|---|---|---|
| `SourceVideoList` | Left sidebar | Lists source videos, add/switch/remove |
| `ClipItem` publish fields | Clip cards | Publish toggle, caption input, schedule time picker, export status badge |
| `ClipList` caption tool | Clip list header | "Captions" button → template input → Apply to All |
| Batch Progress Overlay | Editor view | Modal overlay showing progress bar + status list + completed/total |
| `batch-indicator` | App header | Compact "Batch: 3/10" indicator during processing |

### Rust Backend Changes

- `Clip` struct: Added `publish_enabled`, `caption`, `scheduled_at`, `export_status`, `exported_file_path`, `telegram_queue_item_id` (all with `#[serde(default)]`)
- `ProjectData`: Added `source_videos: Vec<SourceVideo>` (with `#[serde(default)]`)
- `load_project`: After deserialization, if `source_videos` is empty and `source_video` is Some, wrap into a single SourceVideo
- `save_project`: Serializes `source_videos` array (writes new format always)

### Verification Steps

1. `npx tsc -b` — TypeScript compiles
2. `npx vite build` — Vite bundles
3. `cargo check` — Rust compiles
4. `npx tauri build` — Full build
5. Manual smoke: open old project file → loads successfully as single source
6. Manual smoke: add multiple sources → switch between them → clips preserved per source
7. Manual smoke: clip publish toggle → set caption + schedule → Process All → exported + queued
8. Manual smoke: batch progress overlay shows during processing
9. Manual smoke: Export view shows source selector when multiple sources

---

## [BUILD & RELEASE NOTES]

### Windows MSVC Environment
Build requires the MSVC compiler toolchain. Use one of:

1. **"x64 Native Tools Command Prompt for VS 2022"** shortcut (Start Menu)
2. **Developer PowerShell for VS 2022** (Start Menu)
3. **Manual initialization:**
   ```cmd
   call "C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvarsall.bat" x64
   npx tauri build
   ```

### Build Output
```
src-tauri\target\release\vcutter.exe                                    ~15 MB
src-tauri\target\release\bundle\msi\VCutter_0.1.0_x64_en-US.msi        ~5 MB
src-tauri\target\release\bundle\nsis\VCutter_0.1.0_x64-setup.exe       ~4 MB
```

### Verified Toolchain
| Component | Version |
|---|---|
| Rust (stable-msvc) | 1.92.0 |
| Tauri CLI | 2.11.2 |
| Node.js | (any 20.19+ / 22.12+) |
| MSVC | v143 (VS 2022 Build Tools 17.14) |
| Windows SDK | 10.0.26100.0 |

---

## [DEPLOYMENT]
See [DEPLOY.md](./DEPLOY.md) for complete deployment instructions covering:
- Prerequisites (Node.js, Rust, FFmpeg)
- Development setup
- Build instructions for Windows and macOS
- Code signing notes
- CI/CD considerations

---

## [AI_ANALYSIS_LAB]

Phase A is a research and architecture layer only. VCutter does not call any AI provider in production, does not store API keys, and does not change the manual import/edit/export/Telegram workflow.

Primary documents:

| File | Purpose |
|---|---|
| `AI_ANALYSIS_LAB_PHASE_A.md` | Provider research, architecture recommendation, privacy notes, and Phase B recommendation |
| `AI_PROVIDER_BENCHMARK.md` | Controlled benchmark plan for Arabic/Egyptian video analysis providers |
| `AI_PROVIDER_INTERFACE.md` | Provider-agnostic analyzer contract and normalized result model |
| `AI_CLIP_SELECTION_SCHEMA.md` | Strict JSON schema and validation rules for AI-generated clip candidates |
| `src/ai/types.ts` | Type-only definitions kept isolated from the running application |

## [AI_PROVIDER_BENCHMARK]

The benchmark is designed for 5-10 representative Arabic/Egyptian clips and compares providers across:

- Transcript quality using WER/CER and manual Arabic review
- Timestamp drift at segment, word, scene, and shot level
- Speaker diarization consistency
- Egyptian dialect and mixed Arabic-English handling
- Clip candidate quality, evidence grounding, and review usefulness
- Processing time, pricing model, privacy posture, and integration complexity

The current shortlist is Azure AI Video Indexer, Azure AI Content Understanding, Arabic-first ASR vendors, Deepgram Arabic, OpenAI transcription, and local Whisper-family models as a privacy-oriented fallback.

## [PROVIDER_INTERFACE]

The provider interface is intentionally normalized around VCutter concepts instead of provider-specific payloads:

- `AnalyzeMediaRequest` carries media reference, language hint, required features, and explicit upload permission.
- `AIAnalysisJob` tracks status, progress, cost estimate, provider metadata, and normalized outputs.
- `TranscriptSegment`, `VideoScene`, `VideoShot`, and `KeyframeReference` describe provider outputs without leaking raw API shapes into the app.
- `ClipCandidate` represents suggested clips that must pass schema validation and human review before use.

This keeps future Azure, Arabic ASR, Deepgram, OpenAI, or local providers replaceable behind one adapter boundary.

## [TRANSCRIPT_FIRST_PIPELINE]

Recommended Phase B architecture is transcript-first:

1. Analyze media with a provider adapter and normalize transcript plus timing.
2. Run schema-constrained clip selection against transcript evidence.
3. Validate clip windows against the source duration and overlap rules.
4. Create draft clip candidates only after user approval.
5. Keep existing manual editing and export controls as the source of truth.

This avoids uncontrolled automatic publishing and keeps the user in charge of final clips.

## [AI_CLIP_SELECTION]

AI clip selection must produce strict structured JSON with:

- Source video ID, start/end milliseconds, title, caption, reason, confidence, and evidence spans
- Optional publish fields that default to disabled
- Evidence tied to transcript or scene/keyframe references
- Validation for duration bounds, ordering, overlap, caption grounding, and confidence range

Invalid candidates are rejected before they can appear in the editor.

## [HUMAN_REVIEW_GATE]

AI output is never considered production-ready by itself. The review gate requires the user to approve every suggested clip before it can become a normal VCutter clip. Publishing remains disabled by default for all AI-created candidates.

## [ORPHANS & PENDING]

AI Phase A complete:

- No production AI integration exists yet.
- No provider credentials are configured or stored.
- No network AI calls are made by VCutter.
- `src/ai/types.ts` is intentionally unused until a later implementation milestone.

Pending for a future approved phase:

- Build a local benchmark runner or harness.
- Add provider adapters behind the documented interface.
- Add secure credential storage and provider consent UX.
- Add review UI for AI clip candidates.
- Run paid/trial account checks for Azure trial/API availability and exact pricing in the target tenant.
- Phase B0 addendum: `AI_BENCHMARK_RUNBOOK.md`, `AI_BENCHMARK_RESULTS_TEMPLATE.md`, `.env.example`, and `src/ai/benchmark/*` define a benchmark kit only. These files are isolated from the VCutter runtime and do not change export, Telegram, manual editing, or Process All behavior.

---

## [AI_ANALYSIS_LAB]

Phase B0 extends the completed Phase A research with a safe benchmark kit. This is still not production AI integration. The app runtime has no AI routes, no AI UI entry point, no provider calls, and no automatic clip creation.

Added Phase B0 files:

| File | Purpose |
|---|---|
| `AI_BENCHMARK_RUNBOOK.md` | Step-by-step benchmark workflow for real Arabic/Egyptian samples |
| `AI_BENCHMARK_RESULTS_TEMPLATE.md` | Manual results table and provider decision matrix |
| `.env.example` | Environment variable names only, with no secrets |
| `src/ai/benchmark/types.ts` | Benchmark-only TypeScript contracts |
| `src/ai/benchmark/scoring.ts` | Pure scoring helpers |
| `src/ai/benchmark/mockProvider.ts` | Deterministic offline provider |
| `src/ai/benchmark/sampleData.ts` | Small mock sample catalog and normalized mock output |

## [AI_PROVIDER_BENCHMARK]

Phase B0 prepares comparison of Azure AI Video Indexer, Azure Content Understanding, Munsit or another Arabic ASR specialist, OpenAI or Whisper fallback, and an offline mock provider.

Benchmark dimensions:

- Transcript quality
- Timestamp accuracy
- Speaker diarization when available
- Clip selection usefulness
- Cost per hour
- Latency
- File limits
- Privacy risk
- Integration difficulty

The benchmark should use 5-10 real Arabic/Egyptian samples of 5-10 minutes each, with at least 2-3 manually corrected reference transcripts for WER/CER.

## [PROVIDER_INTERFACE]

Future provider adapters must return normalized outputs only:

- `TranscriptSegment[]`
- `PromptContentSegment[]`
- `ClipCandidate[]`

The benchmark evaluates normalized outputs through `ProviderBenchmarkResult`, not vendor-specific raw JSON. This keeps future provider work isolated behind the documented adapter boundary.

## [ORPHANS & PENDING]

Phase B0 current state:

- Benchmark kit is ready for offline mock runs.
- `.env.example` is committed, while `.env` and local env variants are ignored.
- Real provider adapters are not implemented yet.
- No API keys are required at build time.
- No benchmark file is imported by the app runtime.
- Manual import, editor, export, Telegram, and Process All behavior remains unchanged.

Pending after Phase B0:

- Collect real Arabic/Egyptian benchmark samples.
- Prepare 2-3 manually corrected reference transcripts.
- Add real provider adapters only after credentials and provider consent are available.
- Run provider comparisons and fill `AI_BENCHMARK_RESULTS_TEMPLATE.md`.
- Choose a production provider only after user review and approval.

## [MILESTONES]

AI milestone addendum:

| # | Milestone | Status |
|---|---|---|
| 12 | AI Provider Benchmark & Analysis Lab Phase A | Complete |
| 13 | AI Benchmark Kit Phase B0 | Complete |

---

## [AI_ANALYSIS_LAB]

Phase B1 adds a local benchmark runner and sample pack structure. This is still isolated benchmark tooling only. VCutter runtime behavior is unchanged: no AI UI route, no provider upload, no export automation, no Telegram automation, and no Process All changes.

Added Phase B1 files:

| File | Purpose |
|---|---|
| `benchmark/samples/README.md` | Sample pack guidance and privacy rules |
| `benchmark/samples/sample-manifest.example.json` | Metadata-only manifest example |
| `benchmark/results/.gitkeep` | Keeps the local results folder in Git |
| `benchmark/reports/.gitkeep` | Keeps the report output folder in Git |
| `scripts/ai-benchmark-runner.mjs` | Mock-only local benchmark runner |

## [AI_PROVIDER_BENCHMARK]

Phase B1 benchmark command:

```bash
npm run ai:benchmark -- benchmark/samples/sample-manifest.example.json
```

The runner reads sample metadata, executes the deterministic mock provider flow, applies scoring, and writes JSON plus Markdown reports under `benchmark/reports/`.

Real video files are not read by the mock runner and must not be committed. Private local media and transcripts belong in ignored folders:

- `benchmark/samples/videos/`
- `benchmark/samples/private/`
- `benchmark/results/private/`

## [PROVIDER_INTERFACE]

The Phase B1 runner uses the normalized benchmark report shape and keeps provider output independent of app runtime structures. It validates the reporting and scoring workflow before real provider adapters are added.

## [ORPHANS & PENDING]

Phase B1 current state:

- Mock benchmark runner is available.
- Real provider adapters are not implemented.
- No API keys are required.
- No cloud upload exists.
- Generated reports should be reviewed before commit and committed only when synthetic/mock.

Pending after Phase B1:

- Add the first real provider adapter behind the normalized interface.
- Validate one provider against real Egyptian Arabic samples.
- Compare provider reports and update the decision matrix.

## [MILESTONES]

AI milestone addendum:

| # | Milestone | Status |
|---|---|---|
| 14 | AI Benchmark Runner Phase B1 | Complete |

---

## [AI_ANALYSIS_LAB]

AI Lab app build addendum:

- `VCutter AI Lab` is a separate test build with product identifier `com.vcutter.ailab`.
- The `AI Lab` tab can run a real OpenAI speech-to-text transcription test.
- API keys are entered by the user and used in memory for one request.
- API keys are not saved to project storage, benchmark reports, or source files.
- The upload limit is capped at 25 MB for this test path.

## [ORPHANS & PENDING]

AI Lab app pending items:

- Add Azure AI Video Indexer adapter.
- Add Arabic ASR vendor adapter.
- Add benchmark report export from UI.
- Add human review workflow before any candidate clip can become a real project clip.
- Keep production export and Telegram workflows unchanged until explicitly approved.

---

## [AI_PROVIDER_BENCHMARK]

Phase B2 adds Speechmatics Batch Speech-to-Text as the first real Arabic benchmark provider. This is AI Lab and benchmark runner integration only.

Speechmatics defaults:

- Region: EU1 (`https://eu1.asr.api.speechmatics.com`)
- Other selectable SaaS regions: US1 and AU1
- Language: `ar`
- Output: `json-v2`
- Operating point: `enhanced`
- Diarization: `speaker`

Jobs are region-bound: creation, polling, transcript fetch, and usage checks must use the same selected base URL.

## [AI_ANALYSIS_LAB]

Speechmatics is available in the `AI Lab` tab beside the OpenAI smoke test. The Speechmatics panel can test connection, upload one local audio/video file, poll a batch job, fetch the transcript, show timestamps/speakers, and preview normalized JSON.

No Speechmatics output creates production clips. Export, Telegram, Process All, and manual editing are untouched.

## [ORPHANS & PENDING]

Speechmatics Phase B2 limits:

- WER/CER scoring is still pending corrected transcript comparison.
- Clip candidate generation is not part of the Speechmatics adapter.
- Usage response shape may vary by account and should be reviewed from raw JSON.
- Production-quality audio extraction/compression is documented for a future phase, not implemented here.

---

## [AUTOMATION_SQLITE_SCHEMA]

Phase C0 adds the SQLite schema foundation for future full automation. Runtime SQLite initialization is deferred to avoid antivirus false positives from native SQLite build artifacts. The committed schema file is `database/automation_schema_v1.sql`.

Core tables:

- `program_profiles`
- `program_sections`
- `training_episodes`
- `training_clips`
- `source_videos`
- `automation_jobs`
- `provider_runs`
- `transcripts`
- `transcript_segments`
- `clip_candidates`
- `render_jobs`
- `telegram_schedules`
- `telegram_publications`
- `automation_logs`

AI Lab now includes an `Automation SQLite Schema` panel that previews the schema and table purposes.

This phase does not start folder watching, does not initialize a runtime database, does not run automatic clipping, and does not publish to Telegram. It only creates the schema foundation for the future automation flow.

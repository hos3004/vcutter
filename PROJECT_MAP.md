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
[Welcome Screen] ----> [Import Source Video]
    |                       |
    |               Native file picker (.mp4, .mov, .avi, .mkv)
    |                       |
    |                       v
    |              FFprobe reads metadata (duration, resolution, fps, codec)
    |                       |
    |                       v
    |              Video Preview (HTML5 <video> element)
    |
    v
[Clip Editor View]
    |-- Clip List (sidebar): create, rename, delete clips
    |-- Each clip: In point, Out point, Name
    |-- Preview shows selected clip range (video scrubber)
    |-- Logo overlay toggle + PNG import
    |-- Text overlay toggle + text input
    |-- Intro video optional import
    |-- Outro video optional import
    |
    v
[Export Panel]
    |-- Select all clips / individual clips
    |-- Output folder picker
    |-- Export button
    |-- Per-clip progress bar (0-100%)
    |-- Status: Queued / Exporting / Done / Error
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
│   ├── types.ts                  # Shared TypeScript types
│   ├── commands/
│   │   ├── project.ts            # invoke('save_project'), invoke('load_project')
│   │   ├── video.ts              # invoke('probe_video'), invoke('get_hw_accel')
│   │   ├── export.ts             # invoke('export_clip'), invoke('export_all'), invoke('open_folder')
│   │   └── telegram.ts           # invoke wrappers for all Telegram commands
│   ├── store/
│   │   ├── projectStore.tsx       # React context: project state, auto-save
│   │   └── telegramStore.tsx      # React context: Telegram settings, queue, scheduler
│   ├── views/
│   │   ├── WelcomeView.tsx       # Import source video with file dialog + ffprobe
│   │   ├── ClipEditorView.tsx    # Main editor: preview + clip list + overlays + media info
│   │   ├── ExportView.tsx        # Export panel with clip selection, progress, output folder, Telegram queue add
│   │   └── TelegramView.tsx      # Telegram settings, queue management, missed items, batch scheduling
│   ├── components/
│   │   ├── VideoPlayer.tsx       # HTML5 <video> wrapper with controls, markers, seek
│   │   ├── ClipList.tsx          # Sidebar: list of clips with add button
│   │   ├── ClipItem.tsx          # Single clip row: name, in/out, select, remove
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
| Check | Result |
|---|---|
| `npx tsc -b` | ✅ Pass |
| `npx vite build` | ✅ Pass (230 KB JS, 13 KB CSS) |
| `cargo check` | ✅ Pass (release profile) |
| `npx tauri build` | ✅ Pass (MSI + NSIS produced) |
| Manual smoke test | ⏳ Pending (see test checklist below) |

**Manual Smoke Test Checklist** (to be run by user after install):
1. Open VCutter
2. Import a real video
3. Create at least 4 clips
4. Export clips
5. Add exported clips to Telegram Queue
6. Test invalid bot token → error message shown
7. Test valid bot token → "Test Connection" succeeds
8. Test invalid chat ID → error message shown
9. Test valid chat/group/channel → success
10. Publish one clip immediately
11. Schedule one clip a few minutes ahead
12. Close app before one scheduled item
13. Reopen app → confirm missed item banner appears
14. Confirm token is masked in UI (shows `1234...5678`)
15. Confirm full token is not logged
16. Confirm previous export pipeline still works (export without Telegram)

### Limitations
- FFmpeg/FFprobe must be installed and available in PATH (not bundled as sidecar yet)
- Font file for text overlay uses FFmpeg default font (no custom font selection)
- Single source video per project (no multi-source)
- No multi-track timeline
- No transitions/effects library
- No preview timeline waveform visualization
- Telegram Bot API 50 MB file size limit; larger videos are blocked with a warning
- Video is loaded entirely into memory for multipart upload (no streaming from disk)
- Scheduler runs only while app is open; missed items are detected on next launch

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

## [BUILD_NOTE]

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
src-tauri\target\release\bundle\nsis\VCutter_0.1.0_x64-setup.exe       ~3 MB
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

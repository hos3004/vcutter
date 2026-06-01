# VCutter - Technical Plan

## [TECH_STACK]

| Technology | Version | Reason |
|---|---|---|
| **Tauri CLI** | 2.11.2 | Latest stable, small binaries, secure IPC, native sidecar support for FFmpeg |
| **Tauri Core** (Rust) | 2.11.2 | Matches CLI, stable Rust bindings |
| **@tauri-apps/api** | 2.11.0 | Matches Tauri core, typed IPC commands |
| **@tauri-apps/plugin-store** | Latest compatible | Persistent key-value project storage (no SQLite overhead) |
| **@tauri-apps/plugin-dialog** | Latest compatible | Native file picker for video/logo/intro/outro import |
| **@tauri-apps/plugin-shell** | Latest compatible | FFmpeg/FFprobe sidecar execution with allowlist |
| **@tauri-apps/plugin-log** | Latest compatible | Structured logging bridge |
| **React** | 19.2.6 | Latest stable, concurrent rendering, widely supported |
| **TypeScript** | 6.0.3 | Latest stable, bridge to TS 7.0 |
| **Vite** | 8.0.14 | Latest stable, fast HMR, native ESM, Tauri plugin support |
| **Rust** | 1.96.0 | Latest stable toolchain (2026-05-28) |
| **FFmpeg/FFprobe** | 7.x (bundled sidecar) | Hardware-accelerated encoding, cross-platform |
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
[Export Pipeline (Rust sidecar)]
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
│   │   └── default.json          # shell, dialog, store permissions
│   ├── binaries/
│   │   ├── ffmpeg.exe            # Windows sidecar
│   │   ├── ffprobe.exe           # Windows sidecar
│   │   ├── ffmpeg (macOS)
│   │   └── ffprobe (macOS)
│   └── src/
│       ├── main.rs               # Tauri entry, plugin registration
│       ├── lib.rs                # Command handlers
│       ├── ffmpeg.rs             # FFmpeg command builder
│       ├── ffprobe.rs            # FFprobe metadata parser
│       ├── export.rs             # Export pipeline orchestration
│       └── progress.rs           # Progress event emitters
├── src/
│   ├── main.tsx                  # React entry
│   ├── App.tsx                   # Root layout, view router
│   ├── types.ts                  # Shared TypeScript types
│   ├── commands/
│   │   ├── project.ts            # invoke('save_project'), invoke('load_project')
│   │   ├── video.ts              # invoke('probe_video'), invoke('get_thumbnail')
│   │   └── export.ts             # invoke('export_clip'), invoke('export_all')
│   ├── store/
│   │   └── projectStore.ts       # React context: project state (clips, logo, text, etc.)
│   ├── views/
│   │   ├── WelcomeView.tsx       # Import source video
│   │   ├── ClipEditorView.tsx    # Main editor: preview + clip list + overlays
│   │   └── ExportView.tsx        # Export panel with progress
│   ├── components/
│   │   ├── VideoPlayer.tsx       # HTML5 <video> wrapper with controls
│   │   ├── ClipList.tsx          # Sidebar: list of clips
│   │   ├── ClipItem.tsx          # Single clip row: name, in/out, select
│   │   ├── TimeInput.tsx         # HH:MM:SS.mmm input component
│   │   ├── OverlayPanel.tsx      # Logo + text overlay settings
│   │   ├── ExportProgress.tsx    # Per-clip progress bar
│   │   └── FilePicker.tsx        # Reusable native file picker wrapper
│   └── utils/
│       ├── time.ts               # Time formatting/conversion helpers
│       └── platform.ts           # Platform detection for HW accel
├── package.json
├── tsconfig.json
├── vite.config.ts
└── PROJECT_MAP.md
```

### Rust Backend Commands

| Command | Input | Output | Description |
|---|---|---|---|
| `probe_video` | `path: String` | `VideoInfo { duration, width, height, fps, codec, audio_codec }` | Calls FFprobe, parses JSON |
| `save_project` | `project: ProjectData` | `()` | Writes JSON to app_data_dir via plugin-store |
| `load_project` | `path: Option<String>` | `ProjectData` | Reads JSON from app_data_dir |
| `export_clip` | `ClipExportOptions` | `()` | Runs FFmpeg for single clip, emits progress via Channel |
| `export_all` | `Vec<ClipExportOptions>` | `()` | Queues all clips, sequential export |
| `open_folder` | `path: String` | `()` | Opens output folder in OS file manager |

### FFmpeg Pipeline (per clip)

```
Input: source_video.mp4, clip { in, out, logo?, text?, intro?, outro? }

Step 1: Extract segment
  ffmpeg -i source.mp4 -ss {in} -to {out} -c copy segment.mp4

Step 2: Build filter complex (if logo or text enabled)
  - Logo: -i logo.png -filter_complex "[0:v][1:v]overlay=x:y"
  - Text: drawtext=fontfile=...:text='{text}':x=10:y=10

Step 3: Concat intro/outro (if provided)
  - Create concat file list
  - ffmpeg -f concat -i list.txt -c copy output.mp4

Step 4: Final encode with HW acceleration
  Windows: -c:v h264_nvenc -preset medium -cq 23
  macOS:   -c:v h264_videotoolbox -allow_sw 1 -quality 70
  Fallback: -c:v libx264 -preset medium -crf 23

Step 5: Emit progress
  Parse FFmpeg stderr "time=XX" line, calculate percentage,
  send via Tauri Channel to frontend
```

### File/Project Storage

- Project saved as `project.json` in `app_data_dir` (Tauri managed)
- Uses `@tauri-apps/plugin-store` (auto-save on close)
- Stores: source video path, clip list, logo path, text config, intro/outro paths
- All media files (logo, intro, outro) stored as absolute paths (user-provided)
- Exported clips saved to user-selected output folder

### Export Progress Handling

```
Frontend                          Rust (export_clip)
   |                                   |
   |-- invoke('export_clip', opts) --> |
   |                                   |-- spawn FFmpeg sidecar
   |                                   |-- parse stderr progress
   |                                   |-- Channel.send(Progress { clipId, percent })
   |   <-- onEvent callback ---------- |
   |   [update UI progress bar]        |
   |                                   |-- Channel.send(Finished { clipId, outputPath })
   |   <------------------------------ |
```

### Error Handling Strategy

| Layer | Approach |
|---|---|
| **FFprobe** | Parse exit code; surface "invalid file" / "codec not supported" messages |
| **FFmpeg** | Capture stderr; on non-zero exit, send structured error with FFmpeg output |
| **File I/O** | Check file existence before operations; meaningful "file not found" errors |
| **Export** | Continue batch on individual clip failure; mark clip as "Error" with reason |
| **Project save** | Try-catch on save/load; auto-recover from corrupted JSON (reset to empty) |
| **Frontend** | Toast notifications for errors; no crash, graceful degradation |

---

## [EXPORT_PIPELINE]

### Clip Export Sequence

```
1. PROBE (already done at import)
   - Confirm source video is accessible

2. EXTRACT SEGMENT
   ffmpeg -i "{source}" -ss {start} -to {end} -c copy -avoid_negative_ts make_zero "{segment}"

3. BUILD FILTERS
   If logo AND text:
     ffmpeg -i "{segment}" -i "{logo}" -vf "overlay={x}:{y},drawtext=text='{text}':fontfile='{font}':fontsize=24:fontcolor=white:x=10:y=10" -c:v libx264 "{filtered}"
   If logo only:
     ffmpeg -i "{segment}" -i "{logo}" -filter_complex "overlay={x}:{y}" "{filtered}"
   If text only:
     ffmpeg -i "{segment}" -vf "drawtext=text='{text}':fontfile='{font}':fontsize=24:fontcolor=white:x=10:y=10" "{filtered}"
   If neither: skip to step 4

4. CONCAT (if intro or outro)
   Create list.txt:
     file '{intro}'
     file '{filtered_or_segment}'
     file '{outro}'
   ffmpeg -f concat -safe 0 -i list.txt -c copy "{concatenated}"

5. FINAL ENCODE (HW accelerated)
   Windows: ffmpeg -i "{input}" -c:v h264_nvenc -preset medium -cq 23 -c:a aac -b:a 192k "{output}.mp4"
   macOS:   ffmpeg -i "{input}" -c:v h264_videotoolbox -allow_sw 1 -quality 70 -c:a aac -b:a 192k "{output}.mp4"
   Fallback: ffmpeg -i "{input}" -c:v libx264 -preset medium -crf 23 -c:a aac -b:a 192k "{output}.mp4"

6. CLEANUP temp files
   Delete segment, filtered, concatenated intermediates
```

### Hardware Acceleration Detection

Rust side on startup:
```rust
// Test for NVIDIA NVENC (Windows)
ffmpeg -hide_banner -encoders 2>/dev/null | grep nvenc

// Test for VideoToolbox (macOS)
ffmpeg -hide_banner -encoders 2>/dev/null | grep videotoolbox
```
Store result in app state; frontend reads via command.

---

## [SAFE_LOGGING]

### Log Levels
- `info`: Normal operations (file imported, clip created, export started/finished)
- `warn`: Non-critical issues (HW accel unavailable, falling back to software encode)
- `error`: Failures (FFmpeg crash, file not found, invalid video)

### Implementation
- Use `tracing` crate in Rust (structured, async-friendly)
- Use `@tauri-apps/plugin-log` for frontend console bridging
- Logs written to `app_data_dir/logs/vcutter.log`
- Max 5MB, rotate on startup
- Log level configurable in app settings (default: `info`)

### Log Format
```
[2026-06-01 14:32:05] INFO  export: Clip "intro_30s" export completed (2.3s)
[2026-06-01 14:32:06] WARN  export: NVENC unavailable, falling back to libx264
[2026-06-01 14:32:07] ERROR ffmpeg: Codec not found: h264_nvenc (exit code 1)
```

---

## [ORPHANS & PENDING]

- [x] Git repository initialized and planning commit created
- [x] Backup branch `backup-before-milestone-1` created
- [x] App shell scaffolded (Milestone 1 complete)
- [ ] FFmpeg/FFprobe binaries need to be downloaded and placed in `src-tauri/binaries/` (platform-specific)
- [ ] Font file for text overlay needs to be selected (ship a default or use system font?)
- [ ] VS Build Tools required for Rust compilation on Windows — `vcvarsall.bat x64` must be invoked before `cargo build`

### Build Note
On Windows, Rust compilation requires MSVC environment. Run builds via:
```
cmd /c "\"C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvarsall.bat\" x64 && npx tauri build"
```
Or use `npx tauri dev` which handles this automatically.

---

## [MILESTONES]

| # | Milestone | Status | Verification |
|---|---|---|---|
| 1 | App shell opens | DONE | `npm run tauri build` produces vcutter.exe (~12MB). React UI loads with 3 placeholder views. Dark theme CSS in place. |
| 2 | Video import works | File picker selects video, FFprobe returns metadata |
| 3 | Preview works | HTML5 video player shows source video, plays/pauses |
| 4 | Clip list works | Create/rename/delete clips, set in/out points |
| 5 | FFprobe reads media info | Duration, resolution, codec displayed in UI |
| 6 | Single clip export works | One clip exported as MP4 to output folder |
| 7 | Logo/text overlay works | PNG logo appears on exported clip; text rendered |
| 8 | Intro/outro concat works | Intro + clip + outro merged correctly |
| 9 | Batch export works | Multiple clips export sequentially with progress |
| 10 | Project save/load works | Close app, reopen, all clips and settings restored |
| 11 | Windows/macOS build plan documented | Platform-specific build scripts, code signing notes |

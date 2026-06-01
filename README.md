# VCutter

Video clipping tool with batch export and Telegram scheduled publishing.

Current build version: **0.1.0**. Treat this as a release-candidate build only
after the manual smoke test in `SMOKE_TEST.md` passes.

## Prerequisites

- **FFmpeg + FFprobe** — must be installed and available in PATH
  - Download: https://ffmpeg.org/download.html
  - Verify: `ffmpeg -version` and `ffprobe -version`
- **Node.js** — 20.19+ or 22.12+
- **Rust** — stable-msvc (Windows) or stable (macOS)
- **Windows only:** VS 2022 Build Tools with MSVC v143 + Windows SDK

## Install & Run

```bash
npm install
npm run tauri dev     # development mode with hot reload
npm run tauri build   # production build (MSI + NSIS on Windows)
```

## Workflow

### 1. Import Video(s)
Click **Import** → **Browse for Video** → select an MP4, MOV, AVI, MKV, WEBM, or WMV file. FFprobe reads metadata (duration, resolution, FPS, codec). You can import multiple videos — each becomes a source in the left sidebar.

### 2. Create Clips
Switch to the **Editor** tab. Select a source video from the left sidebar. Use the video player to find in/out points, then click **+ Add** to create a clip. Each clip has:
- **Name** — editable inline
- **In/Out points** — HH:MM:SS input or set from current player position
- **Publish toggle** — enable Telegram publishing for this clip
- **Caption** — custom caption (or leave blank to use template)
- **Schedule time** — optional datetime for scheduled publishing

### 3. Configure Overlays & Intro/Outro
Use the overlay panel to add a logo PNG, text overlay with custom font size/color, and optional intro/outro videos.

### 4. Export
Go to the **Export** tab. Select output folder, choose which clips to export, and click **Export Selected**. Progress is shown per clip.

### 5. Process All (Batch)
In the **Editor** tab, click **Process All** to sequentially export all clips across all source videos. Clips with publish enabled are automatically added to the Telegram queue with their caption and schedule time.

### 6. Telegram Publishing
Go to the **Telegram** tab.

**Setup:**
1. Create a bot via [@BotFather](https://t.me/BotFather) and get the bot token
2. Get your chat/group/channel ID
3. Enter bot token and chat ID in settings
4. Click **Test Connection** to validate
5. (Optional) Set a caption template with `{clipName}`, `{date}`, `{time}`, `{duration}`, `{fileName}`, and `{sourceName}` placeholders

**Queue management:**
- Add exported clips to the queue
- Edit captions per item
- Reschedule items with custom datetime
- **Batch Schedule**: set a start time + interval to space out multiple uploads
- **Publish Now**: immediately upload a queued item
- Click **Retry** on failed items, **Skip** to cancel

**Persistence and privacy:** Telegram settings and queue data are stored in the
local app data directory so they survive app restarts. The bot token is masked
in the UI and Rust logs, but it is stored locally in plaintext JSON on this
machine. Treat the Windows user account and app data folder as sensitive.

Scheduled publishing only runs while the app is open and the Telegram
publishing toggle is enabled.

**Scheduler limitation:** The Telegram scheduler polls every 30 seconds while the app is open. If you close the app before a scheduled publish time, the item will be marked as **missed** on next launch — you can Publish Now, Reschedule, or Skip it.

**File size limit:** Telegram Bot API has a 50 MB upload limit. Files exceeding this are marked `blocked_too_large`.

## Limitations

- FFmpeg/FFprobe must be installed separately (not bundled as sidecar)
- Scheduler runs only while app is open
- Sequential rendering (one clip at a time) — no parallel FFmpeg
- Telegram Bot API 50 MB file size limit
- No undo/redo for clip edits
- No multi-track timeline or transitions
- Manual smoke testing is required before client delivery

## Build Notes

### Windows
Build requires MSVC compiler toolchain. Use one of:
- **"x64 Native Tools Command Prompt for VS 2022"** (Start Menu)
- Developer PowerShell for VS 2022

Or manually:
```cmd
call "C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvarsall.bat" x64
npx tauri build
```

### macOS
```bash
npm run tauri build
```

## Documentation

- [DESIGN.md](./DESIGN.md) — Design system documentation
- [PROJECT_MAP.md](./PROJECT_MAP.md) — Technical architecture and roadmap
- [SMOKE_TEST.md](./SMOKE_TEST.md) — Manual smoke test checklist
- [DEPLOY.md](./DEPLOY.md) — Deployment instructions

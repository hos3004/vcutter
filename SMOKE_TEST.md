# VCutter Smoke Test Checklist

Run these tests manually after installing the release build.

## Install & Launch

- [ ] Install using **NSIS** (`VCutter_0.1.0_x64-setup.exe`) or **MSI** (`VCutter_0.1.0_x64_en-US.msi`)
- [ ] Open app from installed shortcut (Start Menu or desktop)
- [ ] App opens to **Import** view with centered upload panel
- [ ] No terminal/console window flashes during launch

## Import — Single Video

- [ ] Click **Browse for Video**, select an MP4 file
- [ ] FFprobe spinner appears briefly, then video loads
- [ ] App auto-navigates to **Editor** view
- [ ] Source video appears in left sidebar
- [ ] Video preview shows the imported file

## Clip Creation

- [ ] Click **+ Add** to create a clip
- [ ] Clip appears in right sidebar with default name
- [ ] Edit clip name inline
- [ ] Drag video progress bar, click **Set In** to set in-point
- [ ] Drag further, click **Set Out** to set out-point
- [ ] Create at least **2 clips**

## Publish Fields

- [ ] Enable **Publish to Telegram** toggle on a clip
- [ ] Caption input field appears
- [ ] Enter a custom caption
- [ ] Schedule time picker appears
- [ ] Set a future schedule time
- [ ] Leave publish disabled on another clip

## Caption Template

- [ ] Click **Captions** button in clip list header
- [ ] Template input appears with `{clipName}`, `{date}`, `{time}` placeholders
- [ ] Click **Apply to All** — all clips get captions populated

## Import — Second Video

- [ ] Click **+ Add** button in source video list (left sidebar)
- [ ] Select a different video file
- [ ] Second source appears in left sidebar
- [ ] Click between source videos — clips are preserved per source

## Process All (Batch Export)

- [ ] Click **Process All** in editor sidebar
- [ ] Batch progress overlay appears with progress bar
- [ ] Shows "completedClips / totalClips" counter
- [ ] All clips export sequentially
- [ ] Export status badges update per clip (exporting → done)
- [ ] On completion, overlay closes or shows "completed"
- [ ] No console window flashes during FFmpeg runs

## Exported Files

- [ ] Locate exported MP4 files in the project output folder
- [ ] Open each MP4 in a media player — video plays correctly
- [ ] Duration matches expected clip length
- [ ] Resolution/codec is correct

## Telegram Queue (from Process All)

- [ ] Switch to **Telegram** tab
- [ ] Queue contains items for clips that had publish enabled
- [ ] Queue item captions match the clip captions or resolved template
- [ ] Queue item scheduled times match the clip scheduled times
- [ ] Queue item file sizes are actual non-zero file sizes
- [ ] Re-run **Process All** â€” existing queued/published items are not duplicated
- [ ] Items with future schedule show status "Pending"
- [ ] Items with no schedule show status "Pending" (ready for Publish Now)

## Telegram — Invalid Settings

- [ ] Enter an invalid bot token (e.g., `12345:invalid`)
- [ ] Enter an invalid chat ID
- [ ] Click **Test Connection**
- [ ] Error message appears (not a crash)
- [ ] Fix token and test again with valid bot + chat
- [ ] Success message appears with chat title

## Telegram — Queue Operations

- [ ] Turn **Enable scheduled publishing** off
- [ ] Due scheduled items remain pending and are not uploaded automatically
- [ ] Turn **Enable scheduled publishing** on again
- [ ] Scheduler resumes for due pending items
- [ ] Click **Publish Now** on a pending item
- [ ] Confirmation dialog appears
- [ ] Confirm — item status changes to "uploading" then "Published"
- [ ] Verify the video appears in your Telegram chat/channel
- [ ] Click **Edit Caption** on another item — edit and save
- [ ] Click **Reschedule** — set a new time and save
- [ ] Click **Skip** on an item — status changes to "Skipped"
- [ ] Click **Remove** on an item — item disappears from queue

## Batch Scheduling

- [ ] Click **Batch Schedule** button
- [ ] Set a start time a few minutes in the future
- [ ] Set interval (e.g., 2 minutes)
- [ ] Select multiple items via checkboxes
- [ ] Click **Apply Batch Schedule**
- [ ] Items show updated scheduled times

## Missed Items

- [ ] Schedule an item 1–2 minutes ahead
- [ ] **Close the app** completely
- [ ] Wait past the scheduled time
- [ ] Reopen the app
- [ ] **Missed Items** banner appears with count
- [ ] Missed item shows: **Publish Now**, **Reschedule**, **Skip** buttons
- [ ] Click **Publish Now** — item publishes
- [ ] Dismiss works after action

## Token Security

- [ ] Bot token input is password-masked by default
- [ ] Click **Show** — token becomes visible
- [ ] Click **Hide** — token is masked again
- [ ] Below the field, masked token displays as `1234...5678`
- [ ] Rust backend does not log the full token
- [ ] Tester understands the token is stored locally in plaintext JSON

## Export View

- [ ] Switch to **Export** tab
- [ ] Source video selector dropdown appears (when multiple sources)
- [ ] Clip checkboxes show all clips from current source
- [ ] **Select all** / deselect works
- [ ] Click **Browse** to select output folder
- [ ] Click **Export Selected** — progress bars appear
- [ ] Progress updates per clip (queued → exporting → done)
- [ ] **Add to Telegram Queue** button appears after exports complete
- [ ] **Back to Editor** navigates back

## Project Save/Load

- [ ] Make edits to clips, captions, schedule times
- [ ] Close app
- [ ] Reopen app
- [ ] Project auto-loads with all edits preserved
- [ ] Source videos, clips, overlay settings intact
- [ ] Interrupted batches do not auto-resume; tester manually reviews and re-runs if needed

## Single-Video Migration (if old project available)

- [ ] Open app with an old pre-Milestone 10 project file
- [ ] Project loads successfully as single source
- [ ] All clips preserved with default publish fields
- [ ] Save project — saved in new multi-video format

## UI Polish

- [ ] Window at normal size (1280×800) — no clipped/overlapping fields
- [ ] Window resized smaller (1000×600) — layout adapts, no broken elements
- [ ] Resized larger (1920×1080) — layout scales, no wasted dead space
- [ ] Navigation buttons highlight correctly (active state)
- [ ] All buttons have consistent hover/active/disabled states
- [ ] Time inputs show correct HH:MM:SS format
- [ ] Scrollbars appear correctly in overflow panels
- [ ] No visual artifacts, text overflow, or alignment issues

## Results

- **Tested by:** ____________
- **Date:** ____________
- **Build version:** ____________
- **Result:** [ ] PASS  [ ] FAIL

If FAIL, list failing items and describe the issue below:

---

## Notes

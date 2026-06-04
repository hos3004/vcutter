# VCutter Local Web for macOS

This distribution runs VCutter as a local web app. The user opens one launcher file, then VCutter runs in the browser at `http://127.0.0.1:3000`.

The packaged zip includes:

- Node.js runtime
- FFmpeg
- FFprobe
- VCutter web UI
- Local Node server
- `Start VCutter.command`

## Build on GitHub

1. Push this repository to GitHub.
2. Open the repository on GitHub.
3. Go to **Actions**.
4. Run **Build Local Web macOS** manually.
5. Download the `VCutter-Local-Web-mac` artifact.

## Build on a Mac

```bash
npm ci
npm install --no-save ffmpeg-static ffprobe-static
npm run package:mac-local-web
```

The output is created in `release/VCutter-Local-Web-mac-*.zip`.

## User Instructions

1. Unzip the package.
2. Double-click `Start VCutter.command`.
3. Use VCutter from the browser window that opens.
4. Exported videos are saved in the `exports` folder next to the launcher.


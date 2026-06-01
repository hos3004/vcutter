# VCutter Deployment Guide

## Prerequisites

### Windows
- **Node.js** 20.19+ or 22.12+ (required by Vite 8.x)
- **Rust** 1.96.0+ (stable-x86_64-pc-windows-msvc)
- **Visual Studio Build Tools 2022** (or VS 2022 Community) with:
  - "Desktop development with C++" workload
  - `vcvarsall.bat` at: `C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvarsall.bat`
- **FFmpeg** 7.x (in PATH for development; see sidecar notes below)
- **WebView2** (included in Windows 11; available via update on Windows 10)

### macOS
- **Node.js** 20.19+ or 22.12+
- **Rust** 1.96.0+ (stable-x86_64-apple-darwin)
- **Xcode** 15+ (command line tools for `cc` and linker)
- **FFmpeg** 7.x (via Homebrew: `brew install ffmpeg`)

---

## Development Setup

```bash
# Clone and install dependencies
git clone <repo> vcutter
cd vcutter
npm install

# Run in development mode
npm run tauri dev
```

### FFmpeg Setup (Development)

Ensure `ffmpeg` and `ffprobe` are available in PATH:

**Windows:**
```powershell
# Download from https://ffmpeg.org/download.html
# Add bin/ folder to PATH
$env:Path += ";C:\ffmpeg\bin"
# Verify
ffmpeg -version
```

**macOS:**
```bash
brew install ffmpeg
ffmpeg -version
```

---

## Build for Distribution

### Windows

```cmd
:: 1. Set up MSVC environment
"C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvarsall.bat" x64

:: 2. Build the app (produces .exe, .msi, .exe setup)
cd D:\path\to\vcutter
npx tauri build
```

Output:
```
src-tauri\target\release\vcutter.exe           # Standalone executable
src-tauri\target\release\bundle\msi\VCutter_0.1.0_x64_en-US.msi   # MSI installer
src-tauri\target\release\bundle\nsis\VCutter_0.1.0_x64-setup.exe  # NSIS installer
```

### macOS

```bash
# Build the app (produces .app and .dmg)
cd /path/to/vcutter
npx tauri build
```

Output:
```
src-tauri/target/release/vcutter                      # Binary
src-tauri/target/release/bundle/dmg/VCutter_0.1.0_x64.dmg  # DMG installer
```

---

## Code Signing

### Windows

1. Acquire a code signing certificate (e.g., DigiCert, Sectigo)
2. Configure in `src-tauri/tauri.conf.json`:
   ```json
   {
     "bundle": {
       "windows": {
         "signCommand": "signtool sign /fd SHA256 /a /f cert.pfx /p password $path"
       }
     }
   }
   ```
3. Tauri will sign the executable automatically during `npx tauri build`

### macOS

1. Enroll in Apple Developer Program
2. Configure in `src-tauri/tauri.conf.json`:
   ```json
   {
     "bundle": {
       "macOS": {
         "signingIdentity": "Developer ID Application: Your Name (TEAMID)"
       }
     }
   }
   ```
3. Run `npx tauri build` — Tauri signs and notarizes automatically

---

## Sidecar Strategy

For production deployment, bundle FFmpeg/FFprobe as Tauri sidecars:

1. Download FFmpeg build (static) for each target platform
2. Place binaries in `src-tauri/binaries/`:
   - `src-tauri/binaries/ffmpeg-x86_64-pc-windows-msvc.exe`
   - `src-tauri/binaries/ffprobe-x86_64-pc-windows-msvc.exe`
   - `src-tauri/binaries/ffmpeg-x86_64-apple-darwin`
   - `src-tauri/binaries/ffprobe-x86_64-apple-darwin`
3. Update `tauri.conf.json` sidecar configuration
4. Update Rust commands to use `app.shell().sidecar("ffmpeg")` instead of `Command::new("ffmpeg")`
5. Rebuild

This eliminates the FFmpeg PATH dependency for end users.

---

## CI/CD Pipeline (GitHub Actions Example)

```yaml
name: Build
on: [push, pull_request]

jobs:
  build:
    strategy:
      matrix:
        os: [windows-latest, macos-latest]
    runs-on: ${{ matrix.os }}

    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: "22" }
      - uses: actions-rust-lang/setup-rust-toolchain@v1

      - name: Install dependencies
        run: npm ci

      - name: Build
        run: npx tauri build
        env:
          TAURI_SIGNING_PRIVATE_KEY: ${{ secrets.TAURI_SIGNING_PRIVATE_KEY }}
          TAURI_SIGNING_PASSWORD: ${{ secrets.TAURI_SIGNING_PASSWORD }}

      - uses: actions/upload-artifact@v4
        with:
          name: vcutter-${{ matrix.os }}
          path: src-tauri/target/release/bundle/
```

---

## System Requirements

- **OS**: Windows 10+ (x64) or macOS 12+ (x64/ARM via Rosetta 2)
- **RAM**: 256 MB minimum, 1 GB recommended
- **Disk**: 50 MB for application + video files
- **FFmpeg**: Must be installed for development; bundle as sidecar for production

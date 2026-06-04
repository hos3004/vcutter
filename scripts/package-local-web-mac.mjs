import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const releaseDir = path.join(rootDir, "release");
const arch = process.arch === "arm64" ? "arm64" : "x64";
const nodeVersion = process.env.VCUTTER_NODE_VERSION || "v22.12.0";
const packageName = `VCutter-Local-Web-mac-${arch}`;
const packageDir = path.join(releaseDir, packageName);

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: rootDir,
    stdio: "inherit",
    shell: process.platform === "win32",
    ...options,
  });
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(" ")} failed`);
  }
}

async function copyDir(source, target) {
  await fsp.cp(source, target, { recursive: true, force: true });
}

async function download(url, target) {
  const response = await fetch(url);
  if (!response.ok || !response.body) {
    throw new Error(`Download failed ${response.status}: ${url}`);
  }
  await fsp.mkdir(path.dirname(target), { recursive: true });
  const file = fs.createWriteStream(target);
  await new Promise((resolve, reject) => {
    response.body.pipeTo(
      new WritableStream({
        write(chunk) {
          file.write(Buffer.from(chunk));
        },
        close() {
          file.end(resolve);
        },
        abort(error) {
          file.destroy();
          reject(error);
        },
      }),
    ).catch(reject);
  });
}

function resolveBinary(moduleName) {
  const value = require(moduleName);
  const binaryPath = typeof value === "string" ? value : value?.path;
  if (!binaryPath || !fs.existsSync(binaryPath)) {
    throw new Error(`Cannot resolve ${moduleName}. Install it before packaging.`);
  }
  return binaryPath;
}

if (process.platform !== "darwin") {
  console.warn("This packager is intended to run on macOS so the included tools match the target Mac.");
}

run("npm", ["run", "build"]);

await fsp.rm(packageDir, { recursive: true, force: true });
await fsp.mkdir(packageDir, { recursive: true });
await copyDir(path.join(rootDir, "dist"), path.join(packageDir, "dist"));
await copyDir(path.join(rootDir, "server"), path.join(packageDir, "server"));
await fsp.mkdir(path.join(packageDir, "tools"), { recursive: true });

const ffmpegPath = resolveBinary("ffmpeg-static");
const ffprobePath = resolveBinary("ffprobe-static");
await fsp.copyFile(ffmpegPath, path.join(packageDir, "tools", "ffmpeg"));
await fsp.copyFile(ffprobePath, path.join(packageDir, "tools", "ffprobe"));
await fsp.chmod(path.join(packageDir, "tools", "ffmpeg"), 0o755);
await fsp.chmod(path.join(packageDir, "tools", "ffprobe"), 0o755);

const nodeArchive = path.join(releaseDir, `node-${nodeVersion}-darwin-${arch}.tar.xz`);
const nodeUrl = `https://nodejs.org/dist/${nodeVersion}/node-${nodeVersion}-darwin-${arch}.tar.xz`;
if (!fs.existsSync(nodeArchive)) {
  console.log(`Downloading ${nodeUrl}`);
  await download(nodeUrl, nodeArchive);
}

const runtimeDir = path.join(packageDir, "runtime");
await fsp.mkdir(runtimeDir, { recursive: true });
run("tar", ["-xJf", nodeArchive, "-C", runtimeDir]);
const extractedNodeDir = path.join(runtimeDir, `node-${nodeVersion}-darwin-${arch}`);
const bundledNodeDir = path.join(runtimeDir, "node");
await fsp.rm(bundledNodeDir, { recursive: true, force: true });
await fsp.rename(extractedNodeDir, bundledNodeDir);

const launcher = `#!/bin/zsh
set -e
DIR="$(cd "$(dirname "$0")" && pwd)"
chmod +x "$DIR/runtime/node/bin/node" "$DIR/tools/ffmpeg" "$DIR/tools/ffprobe" 2>/dev/null || true
xattr -dr com.apple.quarantine "$DIR" 2>/dev/null || true
export VCUTTER_OPEN_BROWSER=1
cd "$DIR"
"$DIR/runtime/node/bin/node" "$DIR/server/local-web-server.mjs"
`;

const launcherPath = path.join(packageDir, "Start VCutter.command");
await fsp.writeFile(launcherPath, launcher);
await fsp.chmod(launcherPath, 0o755);

await fsp.writeFile(
  path.join(packageDir, "README.txt"),
  `VCutter Local Web for macOS

1. Double-click "Start VCutter.command".
2. The app opens in your browser at http://127.0.0.1:3000.
3. Exported clips are saved in the "exports" folder next to this file.

Everything required to run is included in this folder: Node.js, FFmpeg, FFprobe, the local server, and the web UI.
`,
);

const zipPath = path.join(releaseDir, `${packageName}.zip`);
await fsp.rm(zipPath, { force: true });
run("ditto", ["-c", "-k", "--sequesterRsrc", "--keepParent", packageDir, zipPath], { cwd: releaseDir });
console.log(`Created ${zipPath}`);

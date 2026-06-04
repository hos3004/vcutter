import http from "node:http";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const distDir = path.join(rootDir, "dist");
const dataDir = path.join(rootDir, "data");
const importsDir = path.join(dataDir, "imports");
const assetsDir = path.join(dataDir, "assets");
const exportsDir = path.join(rootDir, "exports");
const tmpDir = path.join(dataDir, "tmp");
const port = Number(process.env.VCUTTER_PORT || 3000);

for (const dir of [dataDir, importsDir, assetsDir, exportsDir, tmpDir]) {
  await fsp.mkdir(dir, { recursive: true });
}

function toolPath(name) {
  const extension = process.platform === "win32" ? ".exe" : "";
  const candidates = [
    path.join(rootDir, "tools", `${name}${extension}`),
    path.join(rootDir, `${name}${extension}`),
    name,
  ];
  return candidates.find((candidate) => candidate === name || fs.existsSync(candidate)) || name;
}

const ffmpeg = toolPath("ffmpeg");
const ffprobe = toolPath("ffprobe");

function json(res, value, status = 200) {
  const body = JSON.stringify(value);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(body),
  });
  res.end(body);
}

function text(res, value, status = 200) {
  res.writeHead(status, { "content-type": "text/plain; charset=utf-8" });
  res.end(value);
}

async function readJson(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
}

function safeName(name) {
  const cleaned = path.basename(name).replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_").trim();
  return cleaned || `file-${Date.now()}`;
}

function uniquePath(dir, filename) {
  const parsed = path.parse(safeName(filename));
  let candidate = path.join(dir, `${parsed.name}${parsed.ext || ".mp4"}`);
  if (!fs.existsSync(candidate)) return candidate;
  for (let index = 2; index < 10000; index += 1) {
    candidate = path.join(dir, `${parsed.name}_${index}${parsed.ext || ".mp4"}`);
    if (!fs.existsSync(candidate)) return candidate;
  }
  return path.join(dir, `${parsed.name}_${Date.now()}${parsed.ext || ".mp4"}`);
}

async function saveRequestBody(req, targetPath) {
  await new Promise((resolve, reject) => {
    const out = fs.createWriteStream(targetPath);
    req.pipe(out);
    req.on("error", reject);
    out.on("error", reject);
    out.on("finish", resolve);
  });
}

function run(args, name = "command") {
  return new Promise((resolve, reject) => {
    const child = spawn(args[0], args.slice(1), { stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${name} failed: ${stderr.trim() || `exit code ${code}`}`));
    });
  });
}

function probeVideo(filePath) {
  return new Promise((resolve, reject) => {
    const child = spawn(ffprobe, [
      "-v",
      "quiet",
      "-print_format",
      "json",
      "-show_format",
      "-show_streams",
      filePath,
    ]);
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => (stdout += chunk.toString()));
    child.stderr.on("data", (chunk) => (stderr += chunk.toString()));
    child.on("error", reject);
    child.on("close", (code) => {
      if (code !== 0) {
        reject(new Error(stderr || "ffprobe failed"));
        return;
      }
      const parsed = JSON.parse(stdout);
      const video = parsed.streams?.find((stream) => stream.codec_type === "video") || {};
      const audio = parsed.streams?.find((stream) => stream.codec_type === "audio") || {};
      const [num, den] = String(video.r_frame_rate || "0/1").split("/").map(Number);
      resolve({
        path: filePath,
        duration: Number(parsed.format?.duration || 0),
        width: Number(video.width || 0),
        height: Number(video.height || 0),
        fps: den ? num / den : 0,
        codec: video.codec_name || "unknown",
        audioCodec: audio.codec_name || "none",
      });
    });
  });
}

function ffmpegTime(seconds) {
  const safe = Math.max(0, Number(seconds) || 0);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${s.toFixed(3).padStart(6, "0")}`;
}

function escapeDrawtext(value) {
  return String(value)
    .replace(/\\/g, "\\\\")
    .replace(/:/g, "\\:")
    .replace(/'/g, "\\'")
    .replace(/%/g, "\\%")
    .replace(/\[/g, "\\[")
    .replace(/\]/g, "\\]")
    .replace(/\r/g, "")
    .replace(/\n/g, "\\n");
}

function parseProgressSeconds(line) {
  if (line.startsWith("out_time=")) {
    const parts = line.slice("out_time=".length).trim().split(":").map(Number);
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  if (line.startsWith("out_time_ms=")) {
    return Number(line.slice("out_time_ms=".length).trim()) / 1_000_000;
  }
  return null;
}

function sendProgress(res, clipId, progress, status, error, outputPath) {
  res.write(
    `${JSON.stringify({
      clip_id: clipId,
      progress,
      status,
      error,
      output_path: outputPath,
    })}\n`,
  );
}

function calculateTelegramBitrates(durationSecs) {
  const totalKbps = Math.floor((48 * 1024 * 1024 * 8) / durationSecs / 1000);
  const audioKbps = durationSecs > 600 ? 64 : 96;
  const videoKbps = totalKbps - audioKbps - 24;
  if (videoKbps < 120) throw new Error("المقطع طويل جدًا ليبقى تحت 50MB بجودة قابلة للاستخدام.");
  return { videoKbps, audioKbps };
}

function logoFilter(outputLabel, isWatanLogo) {
  if (isWatanLogo) {
    return `[1:v]scale=w=219:h=122:force_original_aspect_ratio=decrease[logo];[0:v][logo]overlay=x=main_w*1634/1920:y=main_h*882/1080[${outputLabel}]`;
  }
  return `[0:v][1:v]overlay=10:10[${outputLabel}]`;
}

function resolveLogoPath(request) {
  if (request.logoPreset === "watan") {
    const besideApp = path.join(rootDir, "logo.png");
    if (fs.existsSync(besideApp)) return besideApp;
  }
  return request.logoPath;
}

async function directCopyExport({ sourcePath, startTime, duration, outputPath, clipId, res }) {
  sendProgress(res, clipId, 0, "exporting");
  const args = [
    ffmpeg,
    "-y",
    "-ss",
    ffmpegTime(startTime),
    "-i",
    sourcePath,
    "-to",
    ffmpegTime(duration),
    "-map",
    "0:v:0?",
    "-map",
    "0:a?",
    "-sn",
    "-dn",
    "-c",
    "copy",
    "-avoid_negative_ts",
    "make_zero",
    "-movflags",
    "+faststart",
    "-progress",
    "pipe:2",
    "-nostats",
    outputPath,
  ];

  await new Promise((resolve, reject) => {
    const child = spawn(args[0], args.slice(1), { stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    let buffer = "";
    child.stderr.on("data", (chunk) => {
      const textChunk = chunk.toString();
      stderr += textChunk;
      buffer += textChunk;
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || "";
      for (const line of lines) {
        const secs = parseProgressSeconds(line);
        if (secs !== null && Number.isFinite(secs)) {
          sendProgress(res, clipId, Math.min(99, Math.max(0, (secs / duration) * 99)), "exporting");
        }
      }
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(stderr.trim() || `Fast copy export failed (${code})`));
    });
  });

  sendProgress(res, clipId, 100, "done", undefined, outputPath);
}

function maskToken(token) {
  if (!token || token.length <= 8) return "****";
  return `${token.slice(0, 4)}...${token.slice(-4)}`;
}

async function validateTelegramBot(token, chatId) {
  const getMe = await fetch(`https://api.telegram.org/bot${token}/getMe`);
  const me = await getMe.json();
  if (!me.ok) throw new Error(`Telegram API error: ${me.description || "Invalid bot token"}`);

  const chatResponse = await fetch(`https://api.telegram.org/bot${token}/getChat?chat_id=${encodeURIComponent(chatId)}`);
  const chat = await chatResponse.json();
  if (!chat.ok) throw new Error(`Chat access error: ${chat.description || "Cannot access chat"}`);

  const botName = me.result?.username || me.result?.first_name || maskToken(token);
  const chatTitle = chat.result?.title || chat.result?.first_name || chatId;
  return `Connected as @${botName} to "${chatTitle}"`;
}

async function sendTelegramVideo({ token, chatId, videoPath, caption, silent, protectContent }) {
  const bytes = await fsp.readFile(videoPath);
  const fileName = path.basename(videoPath);
  const form = new FormData();
  form.set("chat_id", chatId);
  form.set("caption", caption || "");
  form.set("parse_mode", "HTML");
  form.set("supports_streaming", "true");
  if (silent) form.set("disable_notification", "true");
  if (protectContent) form.set("protect_content", "true");
  form.set("video", new Blob([bytes], { type: "video/mp4" }), fileName);

  const response = await fetch(`https://api.telegram.org/bot${token}/sendVideo`, {
    method: "POST",
    body: form,
  });
  const result = await response.json();
  if (!result.ok) throw new Error(`Telegram upload failed: ${result.description || "Unknown error"}`);
}

async function exportClip(payload, res) {
  const request = payload.request;
  const clipId = request.clipId;
  const duration = request.endTime - request.startTime;
  if (duration <= 0) throw new Error("End time must be greater than start time");

  const outputBase = request.outputPath ? path.basename(request.outputPath) : `${clipId}.mp4`;
  const finalOutput = uniquePath(exportsDir, outputBase);
  const segmentPath = path.join(tmpDir, `segment_${clipId}.mp4`);
  const filteredPath = path.join(tmpDir, `filtered_${clipId}.mp4`);
  const profile = request.exportProfile || "original";
  const hasLogo = request.logoEnabled && request.logoPath;
  const hasText = request.textEnabled && request.text;
  const hasIntro = Boolean(request.introPath);
  const hasOutro = Boolean(request.outroPath);

  if (profile === "original" && !hasLogo && !hasText && !hasIntro && !hasOutro) {
    await directCopyExport({
      sourcePath: request.sourcePath,
      startTime: request.startTime,
      duration,
      outputPath: finalOutput,
      clipId,
      res,
    });
    return;
  }

  sendProgress(res, clipId, 0, "exporting");
  await run(
    [
      ffmpeg,
      "-y",
      "-ss",
      ffmpegTime(request.startTime),
      "-i",
      request.sourcePath,
      "-to",
      ffmpegTime(duration),
      "-map",
      "0:v:0?",
      "-map",
      "0:a?",
      "-sn",
      "-dn",
      "-c",
      "copy",
      "-avoid_negative_ts",
      "make_zero",
      segmentPath,
    ],
    "segment extraction",
  );
  sendProgress(res, clipId, 20, "exporting");

  let finalInput = segmentPath;
  if ((request.logoEnabled && request.logoPath) || (request.textEnabled && request.text)) {
    const args = [ffmpeg, "-y", "-i", segmentPath];
    if (request.logoEnabled && request.logoPath) args.push("-i", resolveLogoPath(request));
    const isWatanLogo = request.logoPreset === "watan";
    const textFilter =
      request.textEnabled && request.text
        ? `drawtext=text='${escapeDrawtext(request.text)}':fontsize=${request.fontSize || 24}:fontcolor=${escapeDrawtext(
            request.fontColor || "white",
          )}:x=10:y=10`
        : "";
    if (request.logoEnabled && request.logoPath && textFilter) {
      args.push("-filter_complex", `${logoFilter("v0", isWatanLogo)};[v0]${textFilter}[v]`, "-map", "[v]", "-map", "0:a?");
    } else if (request.logoEnabled && request.logoPath) {
      args.push("-filter_complex", logoFilter("v", isWatanLogo), "-map", "[v]", "-map", "0:a?");
    } else if (textFilter) {
      args.push("-vf", textFilter);
    }
    args.push("-c:v", "libx264", "-preset", "medium", "-crf", "23", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", filteredPath);
    await run(args, "filtering");
    finalInput = filteredPath;
    sendProgress(res, clipId, 45, "exporting");
  }

  sendProgress(res, clipId, 70, "exporting");
  const args = [ffmpeg, "-y", "-i", finalInput, "-c:v", "libx264", "-preset", profile === "compressed" ? "slow" : "medium"];
  if (profile === "telegram") {
    const { videoKbps } = calculateTelegramBitrates(duration);
    args.push("-b:v", `${videoKbps}k`, "-maxrate", `${videoKbps}k`, "-bufsize", `${videoKbps * 2}k`);
  } else if (profile === "medium") {
    args.push("-b:v", "1800k", "-maxrate", "1800k", "-bufsize", "3600k");
  } else {
    args.push("-crf", profile === "compressed" ? "28" : "22");
  }
  if (["telegram", "medium", "compressed"].includes(profile)) {
    args.push("-vf", "scale=w=min(1280\\,iw):h=min(720\\,ih):force_original_aspect_ratio=decrease");
  }
  const audioBitrate = profile === "telegram" ? `${calculateTelegramBitrates(duration).audioKbps}k` : profile === "compressed" ? "96k" : profile === "medium" ? "128k" : "192k";
  args.push("-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", audioBitrate, "-movflags", "+faststart", "-progress", "pipe:2", "-nostats", finalOutput);

  await new Promise((resolve, reject) => {
    const child = spawn(args[0], args.slice(1), { stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    let buffer = "";
    child.stderr.on("data", (chunk) => {
      const textChunk = chunk.toString();
      stderr += textChunk;
      buffer += textChunk;
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || "";
      for (const line of lines) {
        const secs = parseProgressSeconds(line);
        if (secs !== null && Number.isFinite(secs)) {
          sendProgress(res, clipId, 70 + Math.min(29, Math.max(0, (secs / duration) * 30)), "exporting");
        }
      }
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(stderr.trim() || `Final encode failed (${code})`));
    });
  });

  await Promise.allSettled([fsp.rm(segmentPath, { force: true }), fsp.rm(filteredPath, { force: true })]);
  sendProgress(res, clipId, 100, "done", undefined, finalOutput);
}

function contentType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return (
    {
      ".html": "text/html; charset=utf-8",
      ".js": "text/javascript; charset=utf-8",
      ".css": "text/css; charset=utf-8",
      ".png": "image/png",
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".mp4": "video/mp4",
      ".webm": "video/webm",
      ".mov": "video/quicktime",
      ".ttf": "font/ttf",
    }[ext] || "application/octet-stream"
  );
}

async function serveStatic(req, res, url) {
  const pathname = decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname);
  const filePath = path.normalize(path.join(distDir, pathname));
  if (!filePath.startsWith(distDir)) return text(res, "Forbidden", 403);
  const resolved = fs.existsSync(filePath) ? filePath : path.join(distDir, "index.html");
  res.writeHead(200, { "content-type": contentType(resolved) });
  fs.createReadStream(resolved).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://${req.headers.host}`);
  try {
    if (url.pathname === "/api/runtime") return json(res, { outputPath: exportsDir });
    if (url.pathname === "/api/hw-accel") return json(res, { available: "none" });
    if (url.pathname === "/api/videos/import" || url.pathname === "/api/files/import") {
      const targetDir = url.pathname.includes("/videos/") ? importsDir : assetsDir;
      const targetPath = uniquePath(targetDir, url.searchParams.get("filename") || "file");
      await saveRequestBody(req, targetPath);
      if (url.pathname.includes("/videos/")) return json(res, await probeVideo(targetPath));
      return json(res, { path: targetPath });
    }
    if (url.pathname === "/api/probe-video") return json(res, await probeVideo((await readJson(req)).path));
    if (url.pathname === "/api/media") {
      const filePath = url.searchParams.get("path") || "";
      if (!fs.existsSync(filePath)) return text(res, "Not found", 404);
      res.writeHead(200, { "content-type": contentType(filePath), "accept-ranges": "bytes" });
      return fs.createReadStream(filePath).pipe(res);
    }
    if (url.pathname === "/api/export-clip") {
      res.writeHead(200, { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-cache" });
      let payload = {};
      try {
        payload = await readJson(req);
        await exportClip(payload, res);
      } catch (error) {
        const clipId = payload?.request?.clipId || "unknown";
        sendProgress(res, clipId, 0, "error", error instanceof Error ? error.message : String(error));
      }
      return res.end();
    }
    if (url.pathname === "/api/open-folder") {
      const { path: folderPath } = await readJson(req);
      spawn(process.platform === "darwin" ? "open" : process.platform === "win32" ? "explorer" : "xdg-open", [folderPath], {
        detached: true,
        stdio: "ignore",
      }).unref();
      return json(res, { ok: true });
    }
    if (url.pathname === "/api/file-size") return json(res, { size: (await fsp.stat((await readJson(req)).path)).size });
    if (url.pathname === "/api/json/save" || url.pathname === "/api/project/save") {
      const { path: filePath, data } = await readJson(req);
      await fsp.mkdir(path.dirname(filePath), { recursive: true });
      await fsp.writeFile(filePath, JSON.stringify(data, null, 2));
      return json(res, { ok: true });
    }
    if (url.pathname === "/api/json/load" || url.pathname === "/api/project/load") {
      return json(res, JSON.parse(await fsp.readFile((await readJson(req)).path, "utf8")));
    }
    if (url.pathname === "/api/telegram/storage-paths") {
      return json(res, {
        settingsPath: path.join(dataDir, "telegram_settings.json"),
        queuePath: path.join(dataDir, "telegram_queue.json"),
      });
    }
    if (url.pathname === "/api/telegram/validate") {
      const { token, chatId } = await readJson(req);
      return json(res, await validateTelegramBot(token, chatId));
    }
    if (url.pathname === "/api/telegram/send-video") {
      await sendTelegramVideo(await readJson(req));
      return json(res, { ok: true });
    }
    return serveStatic(req, res, url);
  } catch (error) {
    return text(res, error instanceof Error ? error.message : String(error), 500);
  }
});

server.listen(port, "127.0.0.1", () => {
  const url = `http://127.0.0.1:${port}`;
  console.log(`VCutter Local Web is running at ${url}`);
  if (process.env.VCUTTER_OPEN_BROWSER !== "0") {
    const opener = process.platform === "darwin" ? "open" : process.platform === "win32" ? "cmd" : "xdg-open";
    const args = process.platform === "win32" ? ["/c", "start", "", url] : [url];
    spawn(opener, args, { detached: true, stdio: "ignore" }).unref();
  }
});

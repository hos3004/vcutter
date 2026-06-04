import { useState, useCallback, useRef } from "react";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { useProject } from "../store/projectStore";
import { useTelegram } from "../store/telegramStore";
import { exportAll, openFolder } from "../commands/export";
import { createProgressChannel } from "../commands/progressChannel";
import ExportProgress from "../components/ExportProgress";
import { apiJson, isTauriRuntime } from "../runtime";
import type { ExportProfile, ExportStatus } from "../types";
import type { ExportProgress as RustExportProgress } from "../commands/export";

interface ExportViewProps {
  onExportComplete: () => void;
}

export default function ExportView({ onExportComplete }: ExportViewProps) {
  const {
    sourceVideos,
    currentSourceIndex,
    sourceVideo,
    clips,
    overlay,
    introPath,
    outroPath,
    outputPath,
    setOutputPath,
    hwAccel,
    updateExportStatus,
    exportStatuses,
    saveProject,
    switchSource,
  } = useProject();

  const { addToQueue, saveQueue } = useTelegram();

  const [exporting, setExporting] = useState(false);
  const [clipSelection, setClipSelection] = useState<Record<string, boolean>>({});
  const [error, setError] = useState("");
  const [exportProfile, setExportProfile] = useState<ExportProfile>("original");
  const exportRef = useRef(false);

  const allSelected = clips.length > 0 && clips.every((c) => clipSelection[c.id]);
  const anySelected = clips.some((c) => clipSelection[c.id]);

  const toggleAll = useCallback(() => {
    const newVal: Record<string, boolean> = {};
    if (!allSelected) {
      clips.forEach((c) => (newVal[c.id] = true));
    }
    setClipSelection(newVal);
  }, [clips, allSelected]);

  const toggleClip = useCallback((id: string) => {
    setClipSelection((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  const handlePickOutput = async () => {
    try {
      if (!isTauriRuntime()) {
        const result = await apiJson<{ outputPath: string }>("/api/runtime");
        setOutputPath(result.outputPath);
        return;
      }

      const result = await openDialog({
        directory: true,
        multiple: false,
        title: "اختر مجلد التصدير",
      });
      if (result) {
        setOutputPath(result as string);
      }
    } catch (err) {
      console.error("Output folder picker error:", err);
    }
  };

  const handleExport = async () => {
    if (exportRef.current) return;
    if (!sourceVideo || !outputPath) {
      setError("اختر مجلد التصدير أولا");
      return;
    }

    const selectedClips = clips.filter((c) => clipSelection[c.id]);
    if (selectedClips.length === 0) {
      setError("اختر مقطعا واحدا على الأقل للتصدير");
      return;
    }

    setError("");
    setExporting(true);
    exportRef.current = true;

    const channel = createProgressChannel<RustExportProgress>();
    channel.onmessage = (progress: RustExportProgress) => {
      const status: ExportStatus = {
        clipId: progress.clip_id,
        status: progress.status as ExportStatus["status"],
        progress: progress.progress,
        error: progress.error,
        outputPath: progress.output_path,
      };
      updateExportStatus(status);
    };

    const requests = selectedClips.map((clip) => {
      const safeName = clip.name.replace(/[<>:"/\\|?*]/g, "_");
      return {
        clipId: clip.id,
        sourcePath: sourceVideo.path,
        startTime: clip.inPoint,
        endTime: clip.outPoint,
        outputPath: `${outputPath}\\${safeName}.mp4`,
        logoEnabled: overlay.logoEnabled,
        logoPath: overlay.logoPath,
        logoPreset: overlay.logoPreset,
        textEnabled: overlay.textEnabled,
        text: overlay.text,
        fontSize: overlay.fontSize,
        fontColor: overlay.fontColor,
        introPath,
        outroPath,
        exportProfile,
      };
    });

    try {
      // Initialize statuses
      selectedClips.forEach((clip) => {
        updateExportStatus({
          clipId: clip.id,
          status: "queued",
          progress: 0,
        });
      });

      // Auto-save project before export
      await saveProject().catch(() => {});

      await exportAll(requests, hwAccel, channel);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setExporting(false);
      exportRef.current = false;
    }
  };

  const handleAddToTelegram = async () => {
    const items = Object.values(exportStatuses)
      .filter((s) => s.status === "done" && s.outputPath)
      .map((s) => {
        const source = sourceVideos.find((sv) => sv.clips.some((clip) => clip.id === s.clipId));
        const clip = source?.clips.find((c) => c.id === s.clipId);
        return {
          clipId: s.clipId,
          clipName: clip?.name || s.clipId,
          sourceName: source?.video.path.split(/[\\/]/).pop(),
          sourcePath: source?.video.path,
          filePath: s.outputPath!,
          caption: clip?.caption,
          scheduledTime: clip?.scheduledAt || undefined,
          duration: clip ? clip.outPoint - clip.inPoint : undefined,
        };
      });
    if (items.length > 0) {
      await addToQueue(items);
      await saveQueue();
    }
  };

  const hasDoneExports = Object.values(exportStatuses).some((s) => s.status === "done");

  const handleOpenFolder = useCallback((path: string) => {
    openFolder(path).catch(console.error);
  }, []);

  return (
    <div className="view-container export-view">
      <div className="export-layout">
        <div className="export-settings">
          <div className="card">
            <div className="card-title">
              إعدادات التصدير
              {sourceVideos.length > 1 && (
                <span className="card-title-sub"> ({sourceVideo?.path.split(/[\\/]/).pop()})</span>
              )}
            </div>
            {sourceVideos.length > 1 && (
              <div className="export-source-selector">
                <label className="field-label">مصدر الفيديو</label>
                <select
                  className="text-input"
                  value={currentSourceIndex}
                  onChange={(e) => switchSource(parseInt(e.target.value))}
                >
                  {sourceVideos.map((sv, idx) => (
                    <option key={idx} value={idx}>
                      {sv.video.path.split(/[\\/]/).pop()} ({sv.clips.length} مقطع)
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="export-clip-selection">
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={toggleAll}
                  disabled={clips.length === 0}
                />
                <span>تحديد كل المقاطع ({clips.length})</span>
              </label>
              {clips.map((clip) => (
                <label key={clip.id} className="checkbox-label clip-check">
                  <input
                    type="checkbox"
                    checked={!!clipSelection[clip.id]}
                    onChange={() => toggleClip(clip.id)}
                  />
                  <span>{clip.name}</span>
                </label>
              ))}
              {clips.length === 0 && (
                <div className="card-description" style={{ marginTop: "0.5rem" }}>
                  لا توجد مقاطع بعد. انتقل إلى المحرر لإضافة مقاطع.
                </div>
              )}
            </div>

            <div style={{ marginTop: "1rem" }}>
              <div className="field-label">مجلد التصدير</div>
              <div className="file-picker-row">
                <input
                  type="text"
                  className="text-input file-picker-input"
                  value={outputPath}
                  onChange={(e) => setOutputPath(e.target.value)}
                  placeholder="اختر مجلد التصدير..."
                  readOnly
                />
                <button className="btn btn-secondary btn-small" onClick={handlePickOutput}>
                  اختيار
                </button>
              </div>
            </div>

            <div className="export-profile-group">
              <div className="field-label">نوع الرندر</div>
              <div className="segmented-control segmented-control-four">
                <button
                  type="button"
                  className={exportProfile === "original" ? "active" : ""}
                  onClick={() => setExportProfile("original")}
                >
                  عادي
                </button>
                <button
                  type="button"
                  className={exportProfile === "medium" ? "active" : ""}
                  onClick={() => setExportProfile("medium")}
                >
                  HD 720
                </button>
                <button
                  type="button"
                  className={exportProfile === "compressed" ? "active" : ""}
                  onClick={() => setExportProfile("compressed")}
                >
                  حجم مضغوط
                </button>
                <button
                  type="button"
                  className={exportProfile === "telegram" ? "active" : ""}
                  onClick={() => setExportProfile("telegram")}
                >
                  تيليجرام &lt; 50 MB
                </button>
              </div>
              {exportProfile === "telegram" && (
                <div className="card-description export-profile-note">
                  يستهدف حوالي 48 ميجابايت لكل مقطع مع bitrate محسوب ودقة 720p أو أقل.
                </div>
              )}
              {exportProfile === "compressed" && (
                <div className="card-description export-profile-note">
                  ضغط H.264 بجودة مقبولة وحجم أصغر: دقة 720p أو أقل، صوت 96k، وقد يكون أبطأ من الرندر العادي.
                </div>
              )}
            </div>

            {error && <div className="error-message" style={{ marginTop: "0.5rem" }}>{error}</div>}

            <div className="export-actions" style={{ marginTop: "1rem" }}>
              <button
                className="btn btn-primary"
                onClick={handleExport}
                disabled={exporting || !anySelected || !outputPath}
              >
                {exporting ? "جاري التصدير..." : "تصدير المحدد"}
              </button>
              {hasDoneExports && (
                <button className="btn btn-secondary" onClick={handleAddToTelegram}>
                  إضافة إلى طابور تيليجرام
                </button>
              )}
              <button className="btn btn-secondary" onClick={onExportComplete}>
                رجوع للمحرر
              </button>
            </div>
          </div>
        </div>
        <div className="export-progress-area">
          <ExportProgress statuses={exportStatuses} onOpenFolder={handleOpenFolder} />
        </div>
      </div>
    </div>
  );
}

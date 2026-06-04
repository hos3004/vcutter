import { useState, useEffect, useCallback, useRef } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { importVideoFile, probeVideo } from "../commands/video";
import { useProject } from "../store/projectStore";
import { useTelegram } from "../store/telegramStore";
import VideoPlayer from "../components/VideoPlayer";
import ClipList from "../components/ClipList";
import OverlayPanel from "../components/OverlayPanel";
import SourceVideoList from "../components/SourceVideoList";
import { exportClip, openFolder } from "../commands/export";
import { createProgressChannel } from "../commands/progressChannel";
import { formatTime, formatTimePrecise, formatDuration } from "../utils/time";
import { apiJson, isTauriRuntime } from "../runtime";
import type { Clip, ExportProfile, ExportStatus } from "../types";
import type { ExportProgress as RustExportProgress } from "../commands/export";

export default function ClipEditorView() {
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
    selectedClipId,
    setOverlay,
    setIntroPath,
    setOutroPath,
    addClip,
    updateClip,
    removeClip,
    selectClip,
    addSourceVideo,
    removeSourceVideo,
    switchSource,
    hwAccel,
    batchState,
    setBatchState,
    updateExportStatus,
    saveProject,
  } = useProject();

  const { addToQueue, saveQueue } = useTelegram();

  const [videoTime, setVideoTime] = useState(0);
  const [videoDuration, setVideoDuration] = useState(0);
  const [preciseMode, setPreciseMode] = useState(false);
  const [importLoading, setImportLoading] = useState(false);
  const [importError, setImportError] = useState("");
  const [showBatchProgress, setShowBatchProgress] = useState(false);
  const [batchExportProfile, setBatchExportProfile] = useState<ExportProfile>("original");
  const exportRef = useRef(false);

  const selectedClip = clips.find((c) => c.id === selectedClipId);

  const handleOpenOutputFolder = useCallback(() => {
    if (!outputPath) return;
    openFolder(outputPath).catch(console.error);
  }, [outputPath]);

  useEffect(() => {
    if (sourceVideo && videoDuration === 0) {
      setVideoDuration(sourceVideo.duration);
    }
  }, [sourceVideo, videoDuration]);

  useEffect(() => {
    if (batchState.isRunning) {
      setShowBatchProgress(true);
    }
  }, [batchState.isRunning]);

  const handleTimeUpdate = useCallback((time: number) => {
    setVideoTime(time);
  }, []);

  const handleSetInPoint = useCallback(() => {
    if (selectedClip) {
      updateClip(selectedClip.id, { inPoint: videoTime });
    }
  }, [selectedClip, videoTime, updateClip]);

  const handleSetOutPoint = useCallback(() => {
    if (selectedClip) {
      updateClip(selectedClip.id, { outPoint: videoTime });
    }
  }, [selectedClip, videoTime, updateClip]);

  const handleAddSourceVideo = async () => {
    setImportError("");
    try {
      if (!isTauriRuntime()) {
        const input = document.createElement("input");
        input.type = "file";
        input.accept = ".mp4,.mov,.avi,.mkv,.webm,.wmv,video/*";
        const file = await new Promise<File | null>((resolve) => {
          input.onchange = () => resolve(input.files?.[0] || null);
          input.click();
        });
        if (!file) return;

        setImportLoading(true);
        const info = await importVideoFile(file);
        addSourceVideo(info);
        return;
      }

      const result = await open({
        multiple: false,
        filters: [
          { name: "فيديوهات", extensions: ["mp4", "mov", "avi", "mkv", "webm", "wmv"] },
        ],
      });
      if (!result) return;

      setImportLoading(true);
      const info = await probeVideo(result as string);
      addSourceVideo(info);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : String(err));
    } finally {
      setImportLoading(false);
    }
  };

  const processBatch = useCallback(async () => {
    if (exportRef.current) return;
    exportRef.current = true;

    let batchOutputPath = outputPath;
    if (!batchOutputPath) {
      try {
        if (!isTauriRuntime()) {
          const result = await apiJson<{ outputPath: string }>("/api/runtime");
          batchOutputPath = result.outputPath;
          setOutputPath(batchOutputPath);
        } else {
        const selectedOutput = await open({
          directory: true,
          multiple: false,
          title: "اختر مجلد التصدير",
        });
        if (!selectedOutput) {
          exportRef.current = false;
          return;
        }
        batchOutputPath = selectedOutput as string;
        setOutputPath(batchOutputPath);
        }
      } catch (err) {
        setImportError(err instanceof Error ? err.message : String(err));
        exportRef.current = false;
        return;
      }
    }

    const allRequests: Array<{
      clip: Clip;
      sourcePath: string;
      sourceName: string;
      duration: number;
      outputDir: string;
    }> = [];

    for (const sv of sourceVideos) {
      for (const clip of sv.clips) {
        allRequests.push({
          clip,
          sourcePath: sv.video.path,
          sourceName: sv.video.path.split(/[\\/]/).pop() || sv.video.path,
          duration: clip.outPoint - clip.inPoint,
          outputDir: batchOutputPath,
        });
      }
    }

    if (allRequests.length === 0) {
      exportRef.current = false;
      return;
    }

    setBatchState({
      isRunning: true,
      currentSourceIndex: 0,
      currentClipIndex: 0,
      totalClips: allRequests.length,
      completedClips: 0,
      statuses: {},
      interrupted: false,
    });
    setShowBatchProgress(true);

    // Initialize clip export statuses
    allRequests.forEach(({ clip }) => {
      updateClip(clip.id, { exportStatus: "pending" });
    });

    const applyTerminalStatus = async (
      request: typeof allRequests[number],
      terminal: ExportStatus,
    ) => {
      updateExportStatus(terminal);
      setBatchState((prev) => ({
        ...prev,
        statuses: { ...prev.statuses, [terminal.clipId]: terminal },
        completedClips: Math.min(prev.completedClips + 1, prev.totalClips),
      }));

      updateClip(request.clip.id, {
        exportStatus: terminal.status === "done" ? "done" : "error",
        exportedFilePath: terminal.outputPath || "",
      });

      if (terminal.status === "done" && terminal.outputPath && request.clip.publishEnabled) {
        const addedItems = await addToQueue([{
          clipId: request.clip.id,
          clipName: request.clip.name,
          sourceName: request.sourceName,
          sourcePath: request.sourcePath,
          filePath: terminal.outputPath,
          caption: request.clip.caption,
          scheduledTime: request.clip.scheduledAt || undefined,
          duration: request.duration,
        }]);
        if (addedItems[0]) {
          updateClip(request.clip.id, { telegramQueueItemId: addedItems[0].id });
        }
      }
    };

    try {
      await saveProject().catch(() => {});

      // Process sequentially
      for (const request of allRequests) {
        const { clip, sourcePath, outputDir } = request;
        const safeName = clip.name.replace(/[<>:"/\\|?*]/g, "_");
        const outputFilePath = `${outputDir}\\${safeName}.mp4`;

        setBatchState((prev) => ({
          ...prev,
          currentClipIndex: prev.currentClipIndex + 1,
          statuses: {
            ...prev.statuses,
            [clip.id]: { clipId: clip.id, status: "queued", progress: 0 },
          },
        }));

        let terminalStatus: ExportStatus | null = null;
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
          setBatchState((prev) => ({
            ...prev,
            statuses: { ...prev.statuses, [progress.clip_id]: status },
          }));
          if (progress.status === "done" || progress.status === "error") {
            terminalStatus = status;
          }
        };

        try {
          await exportClip(
            {
              clipId: clip.id,
              sourcePath,
              startTime: clip.inPoint,
              endTime: clip.outPoint,
              outputPath: outputFilePath,
              logoEnabled: overlay.logoEnabled,
              logoPath: overlay.logoPath,
              logoPreset: overlay.logoPreset,
              textEnabled: overlay.textEnabled,
              text: overlay.text,
              fontSize: overlay.fontSize,
              fontColor: overlay.fontColor,
              introPath,
              outroPath,
              exportProfile: batchExportProfile,
            },
            hwAccel,
            channel,
          );
        } catch (err) {
          terminalStatus = {
            clipId: clip.id,
            status: "error",
            progress: 0,
            error: err instanceof Error ? err.message : String(err),
          };
        }

        if (!terminalStatus) {
          terminalStatus = {
            clipId: clip.id,
            status: "error",
            progress: 0,
            error: "انتهى التصدير بدون حالة نهائية واضحة.",
          };
        }

        await applyTerminalStatus(request, terminalStatus);
      }
    } catch (err) {
      console.error("Batch processing error:", err);
    } finally {
      setBatchState((prev) => ({
        ...prev,
        isRunning: false,
      }));
      exportRef.current = false;
      // Save queue after batch completes
      await saveQueue().catch(() => {});
      await saveProject().catch(() => {});
    }
  }, [sourceVideos, outputPath, setOutputPath, overlay, introPath, outroPath, batchExportProfile, hwAccel, updateClip, updateExportStatus, addToQueue, saveProject, saveQueue]);

  const hasPublishClips = clips.some((c) => c.publishEnabled);

  if (sourceVideos.length === 0) {
    return (
      <div className="view-container">
        <div className="empty-state">
          <div className="empty-state-text">لا توجد فيديوهات مستوردة</div>
          <div className="empty-state-sub">اضغط + إضافة لاستيراد فيديو</div>
          <button className="btn btn-primary btn-large" onClick={handleAddSourceVideo} disabled={importLoading} style={{ marginTop: "1rem" }}>
            {importLoading ? "جاري التحليل..." : "استيراد فيديو"}
          </button>
          {importError && <div className="error-message" style={{ marginTop: "0.5rem" }}>{importError}</div>}
        </div>
      </div>
    );
  }

  return (
    <div className="view-container editor-view">
      <div className="editor-layout">
        <SourceVideoList
          sources={sourceVideos}
          currentIndex={currentSourceIndex}
          onSwitch={switchSource}
          onRemove={removeSourceVideo}
          onAdd={handleAddSourceVideo}
        />
        <div className="editor-main">
          <div className="editor-preview">
            <VideoPlayer
              src={sourceVideo!.path}
              currentTime={videoTime}
              onTimeUpdate={handleTimeUpdate}
              onLoadedMetadata={(d) => setVideoDuration(d)}
              inPoint={selectedClip?.inPoint}
              outPoint={selectedClip?.outPoint}
              overlay={overlay}
            />
            <div className="editor-info-bar">
              <div className="editor-info-item">
                <span className="info-label">المصدر:</span>
                <span className="info-value">{sourceVideo!.path.split(/[\\/]/).pop()}</span>
              </div>
              <div className="editor-info-item">
                <span className="info-label">المدة:</span>
                <span className="info-value">{formatDuration(sourceVideo!.duration)}</span>
              </div>
              <div className="editor-info-item">
                <span className="info-label">الدقة:</span>
                <span className="info-value">{sourceVideo!.width}x{sourceVideo!.height}</span>
              </div>
              <div className="editor-info-item">
                <span className="info-label">الإطارات:</span>
                <span className="info-value">{sourceVideo!.fps.toFixed(2)}</span>
              </div>
              <div className="editor-info-item">
                <span className="info-label">الترميز:</span>
                <span className="info-value">{sourceVideo!.codec}</span>
              </div>
              <div className="editor-info-item">
                <span className="info-label">التسريع:</span>
                <span className="info-value">{hwAccel === "none" ? "بدون" : hwAccel.toUpperCase()}</span>
              </div>
            </div>
          </div>
          <div className="editor-preview-controls">
            {selectedClip && (
              <div className="in-out-controls">
                <button className="btn btn-small btn-secondary" onClick={handleSetInPoint} title="تعيين بداية المقطع عند الموضع الحالي">
                  تعيين البداية ({preciseMode ? formatTimePrecise(selectedClip.inPoint) : formatTime(selectedClip.inPoint)})
                </button>
                <button className="btn btn-small btn-secondary" onClick={handleSetOutPoint} title="تعيين نهاية المقطع عند الموضع الحالي">
                  تعيين النهاية ({preciseMode ? formatTimePrecise(selectedClip.outPoint) : formatTime(selectedClip.outPoint)})
                </button>
              </div>
            )}
            <button
              className={`btn btn-small ${preciseMode ? "btn-primary" : "btn-secondary"}`}
              onClick={() => setPreciseMode(!preciseMode)}
              title="تبديل عرض الوقت التفصيلي"
              style={{ marginLeft: "auto" }}
            >
              {preciseMode ? "تفصيلي" : "بسيط"}
            </button>
          </div>
          <div className="editor-production-tools">
            <OverlayPanel
              overlay={overlay}
              introPath={introPath}
              outroPath={outroPath}
              onOverlayChange={setOverlay}
              onIntroPathChange={setIntroPath}
              onOutroPathChange={setOutroPath}
            />
            <div className="card batch-actions">
              <div className="card-title">إنتاج جماعي</div>
              <div className="card-description">
                معالجة كل المقاطع من كل مصادر الفيديو بالترتيب.
              </div>
              <div className="batch-quality-control">
                <div className="field-label">جودة الإنتاج</div>
                <div className="segmented-control segmented-control-three">
                  <button
                    type="button"
                    className={batchExportProfile === "original" ? "active" : ""}
                    onClick={() => setBatchExportProfile("original")}
                    disabled={batchState.isRunning}
                  >
                    جودة أصلية
                  </button>
                  <button
                    type="button"
                    className={batchExportProfile === "medium" ? "active" : ""}
                    onClick={() => setBatchExportProfile("medium")}
                    disabled={batchState.isRunning}
                  >
                    HD 720
                  </button>
                  <button
                    type="button"
                    className={batchExportProfile === "compressed" ? "active" : ""}
                    onClick={() => setBatchExportProfile("compressed")}
                    disabled={batchState.isRunning}
                  >
                    حجم مضغوط
                  </button>
                </div>
              </div>
              <div className="batch-action-row">
                <button
                  className="btn btn-primary"
                  onClick={processBatch}
                  disabled={batchState.isRunning}
                >
                  {batchState.isRunning ? "جاري المعالجة..." : "معالجة الكل"}
                </button>
                {outputPath && (
                  <button
                    className="btn btn-secondary"
                    onClick={handleOpenOutputFolder}
                    disabled={batchState.isRunning}
                  >
                    مجلد التصدير
                  </button>
                )}
              </div>
              {hasPublishClips && !batchState.isRunning && (
                <div className="card-description" style={{ marginTop: "0.375rem", fontSize: "0.75rem" }}>
                  المقاطع المفعلة للنشر على تيليجرام ستضاف للطابور بعد التصدير.
                </div>
              )}
              {!outputPath && (
                <div className="card-description" style={{ marginTop: "0.375rem", fontSize: "0.75rem", color: "var(--warning)" }}>
                  سيطلب منك اختيار مجلد التصدير قبل بدء المعالجة.
                </div>
              )}
              {importError && <div className="error-message" style={{ marginTop: "0.5rem" }}>{importError}</div>}
            </div>
          </div>
        </div>
        <div className="editor-sidebar">
          <ClipList
            clips={clips}
            selectedClipId={selectedClipId}
            maxDuration={sourceVideo!.duration}
            precise={preciseMode}
            onSelectClip={selectClip}
            onUpdateClip={updateClip}
            onRemoveClip={removeClip}
            onAddClip={addClip}
          />
        </div>
      </div>

      {/* Batch Progress Overlay */}
      {showBatchProgress && (
        <div className="batch-overlay" onClick={() => { if (!batchState.isRunning) setShowBatchProgress(false); }}>
          <div className="batch-overlay-content" onClick={(e) => e.stopPropagation()}>
            <div className="card-title">
              {batchState.isRunning
                ? "جاري المعالجة الجماعية..."
                : batchState.completedClips >= batchState.totalClips
                  ? "اكتملت المعالجة"
                  : "المعالجة غير مكتملة"}
            </div>
            <div className="batch-progress-summary">
              <span>تم: {batchState.completedClips} / {batchState.totalClips}</span>
              {batchState.totalClips > 0 && (
                <span className="batch-percent">
                  ({Math.round((batchState.completedClips / batchState.totalClips) * 100)}%)
                </span>
              )}
            </div>
            <div className="progress-bar-container">
              <div
                className="progress-bar"
                style={{ width: `${batchState.totalClips > 0 ? (batchState.completedClips / batchState.totalClips) * 100 : 0}%` }}
              />
            </div>
            <div className="batch-status-list">
              {Object.values(batchState.statuses).slice(-10).map((s) => (
                <div key={s.clipId} className={`batch-status-item ${s.status}`}>
                  <span className="batch-status-name">{s.clipId}</span>
                  <span className={`status-badge ${s.status === "done" ? "done" : s.status === "error" ? "error" : s.status === "exporting" ? "exporting" : "queued"}`}>
                    {s.status}
                  </span>
                </div>
              ))}
            </div>
            {!batchState.isRunning && (
              <div style={{ marginTop: "0.75rem", textAlign: "right" }}>
                <button className="btn btn-secondary" onClick={() => setShowBatchProgress(false)}>
                  إغلاق
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

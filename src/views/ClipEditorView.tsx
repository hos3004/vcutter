import { useState, useEffect, useCallback } from "react";
import { useProject } from "../store/projectStore";
import VideoPlayer from "../components/VideoPlayer";
import ClipList from "../components/ClipList";
import OverlayPanel from "../components/OverlayPanel";
import { formatTime, formatTimePrecise, formatDuration } from "../utils/time";

export default function ClipEditorView() {
  const {
    sourceVideo,
    clips,
    overlay,
    introPath,
    outroPath,
    selectedClipId,
    setOverlay,
    setIntroPath,
    setOutroPath,
    addClip,
    updateClip,
    removeClip,
    selectClip,
    hwAccel,
  } = useProject();

  const [videoTime, setVideoTime] = useState(0);
  const [videoDuration, setVideoDuration] = useState(0);
  const [preciseMode, setPreciseMode] = useState(false);

  const selectedClip = clips.find((c) => c.id === selectedClipId);

  useEffect(() => {
    if (sourceVideo && videoDuration === 0) {
      setVideoDuration(sourceVideo.duration);
    }
  }, [sourceVideo, videoDuration]);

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

  if (!sourceVideo) {
    return (
      <div className="view-container">
        <div className="empty-state">
          <div className="empty-state-text">No video imported</div>
          <div className="empty-state-sub">Go to Import to select a source video</div>
        </div>
      </div>
    );
  }

  return (
    <div className="view-container editor-view">
      <div className="editor-layout">
        <div className="editor-main">
          <div className="editor-preview">
            <VideoPlayer
              src={sourceVideo.path}
              currentTime={videoTime}
              onTimeUpdate={handleTimeUpdate}
              onLoadedMetadata={(d) => setVideoDuration(d)}
              inPoint={selectedClip?.inPoint}
              outPoint={selectedClip?.outPoint}
            />
            <div className="editor-info-bar">
              <div className="editor-info-item">
                <span className="info-label">Source:</span>
                <span className="info-value">{sourceVideo.path.split(/[\\/]/).pop()}</span>
              </div>
              <div className="editor-info-item">
                <span className="info-label">Duration:</span>
                <span className="info-value">{formatDuration(sourceVideo.duration)}</span>
              </div>
              <div className="editor-info-item">
                <span className="info-label">Resolution:</span>
                <span className="info-value">{sourceVideo.width}x{sourceVideo.height}</span>
              </div>
              <div className="editor-info-item">
                <span className="info-label">FPS:</span>
                <span className="info-value">{sourceVideo.fps.toFixed(2)}</span>
              </div>
              <div className="editor-info-item">
                <span className="info-label">Codec:</span>
                <span className="info-value">{sourceVideo.codec}</span>
              </div>
              <div className="editor-info-item">
                <span className="info-label">HW:</span>
                <span className="info-value">{hwAccel === "none" ? "None" : hwAccel.toUpperCase()}</span>
              </div>
            </div>
          </div>
          <div className="editor-preview-controls">
            {selectedClip && (
              <div className="in-out-controls">
                <button className="btn btn-small btn-secondary" onClick={handleSetInPoint} title="Set in point to current position">
                  Set In ({preciseMode ? formatTimePrecise(selectedClip.inPoint) : formatTime(selectedClip.inPoint)})
                </button>
                <button className="btn btn-small btn-secondary" onClick={handleSetOutPoint} title="Set out point to current position">
                  Set Out ({preciseMode ? formatTimePrecise(selectedClip.outPoint) : formatTime(selectedClip.outPoint)})
                </button>
              </div>
            )}
            <button
              className={`btn btn-small ${preciseMode ? "btn-primary" : "btn-secondary"}`}
              onClick={() => setPreciseMode(!preciseMode)}
              title="Toggle precise time display (HH:MM:SS.mmm)"
              style={{ marginLeft: "auto" }}
            >
              {preciseMode ? "Precise" : "Simple"}
            </button>
          </div>
        </div>
        <div className="editor-sidebar">
          <ClipList
            clips={clips}
            selectedClipId={selectedClipId}
            maxDuration={sourceVideo.duration}
            precise={preciseMode}
            onSelectClip={selectClip}
            onUpdateClip={updateClip}
            onRemoveClip={removeClip}
            onAddClip={addClip}
          />
          <OverlayPanel
            overlay={overlay}
            introPath={introPath}
            outroPath={outroPath}
            onOverlayChange={setOverlay}
            onIntroPathChange={setIntroPath}
            onOutroPathChange={setOutroPath}
          />
        </div>
      </div>
    </div>
  );
}

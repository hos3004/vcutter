import { useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { probeVideo } from "../commands/video";
import { useProject } from "../store/projectStore";

interface WelcomeViewProps {
  onVideoImported: () => void;
}

export default function WelcomeView({ onVideoImported }: WelcomeViewProps) {
  const { addSourceVideo, sourceVideos } = useProject();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleImport = async () => {
    setError("");
    try {
      const result = await open({
        multiple: false,
        filters: [
          { name: "Videos", extensions: ["mp4", "mov", "avi", "mkv", "webm", "wmv"] },
        ],
      });
      if (!result) return;

      setLoading(true);
      const info = await probeVideo(result as string);
      addSourceVideo(info);
      onVideoImported();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  const hasExisting = sourceVideos.length > 0;

  return (
    <div className="view-container welcome-view">
      <div className="import-panel">
        <div className="import-panel-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <polygon points="23 7 16 12 23 17 23 7" />
            <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
          </svg>
        </div>
        <div className="import-panel-title">
          {hasExisting ? "Add Another Video" : "Import a Video"}
        </div>
        <div className="import-panel-description">
          {hasExisting
            ? "Import an additional video file to create clips from a new source."
            : "Select a video file to get started. Analyze its metadata and begin creating clips."}
        </div>
        <div className="import-panel-formats">
          Supported formats: MP4, MOV, AVI, MKV, WEBM, WMV
        </div>
        <button className="btn btn-primary btn-large" onClick={handleImport} disabled={loading}>
          {loading ? (
            <span>Analyzing...</span>
          ) : (
            <span>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: "6px", verticalAlign: "middle" }}>
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="17 8 12 3 7 8" />
                <line x1="12" y1="3" x2="12" y2="15" />
              </svg>
              {hasExisting ? "Browse for Video" : "Browse for Video"}
            </span>
          )}
        </button>
        {error && <div className="error-message">{error}</div>}
      </div>
    </div>
  );
}

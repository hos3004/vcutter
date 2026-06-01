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
      <div className="empty-state">
        <div className="empty-state-icon">
          <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
          </svg>
        </div>
        {hasExisting ? (
          <>
            <div className="empty-state-text">Add another source video</div>
            <div className="empty-state-sub">
              Import an additional video file to create clips from
            </div>
          </>
        ) : (
          <>
            <div className="empty-state-text">Import a source video</div>
            <div className="empty-state-sub">
              Select a video file to start creating clips
            </div>
          </>
        )}
        <button className="btn btn-primary btn-large" onClick={handleImport} disabled={loading}>
          {loading ? "Analyzing..." : hasExisting ? "Add Another Video" : "Import Video"}
        </button>
        {error && <div className="error-message">{error}</div>}
      </div>
    </div>
  );
}

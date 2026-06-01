import type { ExportStatus } from "../types";

interface ExportProgressProps {
  statuses: Record<string, ExportStatus>;
  onOpenFolder?: (path: string) => void;
}

export default function ExportProgress({ statuses, onOpenFolder }: ExportProgressProps) {
  const entries = Object.values(statuses);

  if (entries.length === 0) {
    return null;
  }

  const total = entries.length;
  const done = entries.filter((s) => s.status === "done").length;
  const errors = entries.filter((s) => s.status === "error").length;

  const getFolderPath = (outputPath: string): string => {
    const sep = outputPath.includes("\\") ? "\\" : "/";
    return outputPath.substring(0, outputPath.lastIndexOf(sep));
  };

  return (
    <div className="export-progress-panel">
      <div className="export-progress-summary">
        <span>{done} / {total} completed</span>
        {errors > 0 && <span className="export-errors">{errors} failed</span>}
      </div>
      <div className="export-progress-list">
        {entries.map((status) => (
          <div key={status.clipId} className={`export-item status-${status.status}`}>
            <div className="export-item-header">
              <span className="export-item-name">Clip {status.clipId.slice(-6)}</span>
              <span className={`status-badge ${status.status}`}>
                {status.status === "queued" && "Queued"}
                {status.status === "exporting" && `${Math.round(status.progress)}%`}
                {status.status === "done" && "Done"}
                {status.status === "error" && "Error"}
              </span>
            </div>
            {status.status === "exporting" && (
              <div className="progress-bar-container">
                <div className="progress-bar" style={{ width: `${status.progress}%` }} />
              </div>
            )}
            {status.error && <div className="export-error-msg">{status.error}</div>}
            {status.status === "done" && onOpenFolder && status.outputPath && (
              <button
                className="btn btn-small btn-secondary"
                style={{ marginTop: "0.375rem" }}
                onClick={() => onOpenFolder(getFolderPath(status.outputPath!))}
              >
                Open folder
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

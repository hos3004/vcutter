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
        <span>{done} / {total} مكتمل</span>
        {errors > 0 && <span className="export-errors">{errors} فشل</span>}
      </div>
      <div className="export-progress-list">
        {entries.map((status) => (
          <div key={status.clipId} className={`export-item status-${status.status}`}>
            <div className="export-item-header">
              <span className="export-item-name">مقطع {status.clipId.slice(-6)}</span>
              <span className={`status-badge ${status.status}`}>
                {status.status === "queued" && "في الانتظار"}
                {status.status === "exporting" && `${Math.round(status.progress)}%`}
                {status.status === "done" && "تم"}
                {status.status === "error" && "خطأ"}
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
                فتح المجلد
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

interface ExportViewProps {
  onExportComplete: () => void;
}

export default function ExportView({ onExportComplete }: ExportViewProps) {
  return (
    <div className="view-container">
      <div className="card">
        <div className="card-title">Export</div>
        <div className="card-description">
          Export all clips as MP4 files. This view will show per-clip progress
          and output settings.
        </div>
        <div style={{ marginTop: "1rem" }}>
          <button className="btn btn-secondary" onClick={onExportComplete}>
            Back to Editor
          </button>
        </div>
      </div>
    </div>
  );
}

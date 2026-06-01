import type { Clip } from "../types";
import TimeInput from "./TimeInput";

interface ClipItemProps {
  clip: Clip;
  isSelected: boolean;
  maxDuration: number;
  precise?: boolean;
  onSelect: () => void;
  onUpdate: (updates: Partial<Clip>) => void;
  onRemove: () => void;
}

export default function ClipItem({
  clip,
  isSelected,
  maxDuration,
  precise = false,
  onSelect,
  onUpdate,
  onRemove,
}: ClipItemProps) {
  return (
    <div className={`clip-item ${isSelected ? "selected" : ""}`} onClick={onSelect}>
      <div className="clip-item-header">
        <input
          className="clip-name-input"
          value={clip.name}
          onChange={(e) => onUpdate({ name: e.target.value })}
          onClick={(e) => e.stopPropagation()}
          spellCheck={false}
        />
        <button className="clip-remove-btn" onClick={(e) => { e.stopPropagation(); onRemove(); }} title="Remove clip">
          &times;
        </button>
      </div>
      <div className="clip-item-times">
        <TimeInput
          seconds={clip.inPoint}
          onChange={(v) => onUpdate({ inPoint: v })}
          max={clip.outPoint - 0.001}
          label="In"
          precise={precise}
        />
        <span className="clip-time-sep">-</span>
        <TimeInput
          seconds={clip.outPoint}
          onChange={(v) => onUpdate({ outPoint: v })}
          max={maxDuration}
          label="Out"
          precise={precise}
        />
      </div>
      <div className="clip-item-publish">
        <label className="checkbox-label" onClick={(e) => e.stopPropagation()}>
          <input
            type="checkbox"
            checked={clip.publishEnabled}
            onChange={(e) => onUpdate({ publishEnabled: e.target.checked })}
          />
          <span>Publish to Telegram</span>
        </label>
      </div>
      {clip.publishEnabled && (
        <div className="clip-item-publish-fields" onClick={(e) => e.stopPropagation()}>
          <div className="field-group">
            <label className="field-label">Caption</label>
            <input
              type="text"
              className="text-input"
              value={clip.caption}
              onChange={(e) => onUpdate({ caption: e.target.value })}
              placeholder="Leave blank to use template"
              spellCheck={false}
            />
          </div>
          <div className="field-group">
            <label className="field-label">Schedule time</label>
            <input
              type="datetime-local"
              className="text-input"
              value={clip.scheduledAt ? new Date(new Date(clip.scheduledAt).getTime() - new Date(clip.scheduledAt).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : ""}
              onChange={(e) => {
                const d = new Date(e.target.value);
                onUpdate({ scheduledAt: d.toISOString() });
              }}
            />
          </div>
        </div>
      )}
      {clip.exportStatus !== "none" && clip.exportStatus !== "done" && clip.exportStatus !== "error" && (
        <div className={`clip-export-status status-badge ${
          clip.exportStatus === "exporting" ? "exporting" : clip.exportStatus === "pending" ? "queued" : clip.exportStatus === "done" ? "done" : "error"
        }`}>
          {clip.exportStatus}
        </div>
      )}
      {clip.exportStatus === "done" && (
        <div className="clip-export-status status-badge done">Exported</div>
      )}
      {clip.exportStatus === "error" && (
        <div className="clip-export-status status-badge error">Export Failed</div>
      )}
    </div>
  );
}

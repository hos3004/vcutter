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
  const exportStatusLabel: Record<string, string> = {
    pending: "قيد الانتظار",
    exporting: "جاري التصدير",
    done: "تم",
    error: "خطأ",
  };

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
        <button className="clip-remove-btn" onClick={(e) => { e.stopPropagation(); onRemove(); }} title="حذف المقطع">
          &times;
        </button>
      </div>
      <div className="clip-item-times">
        <TimeInput
          seconds={clip.inPoint}
          onChange={(v) => onUpdate({ inPoint: v })}
          max={clip.outPoint - 0.001}
          label="البداية"
          precise={precise}
        />
        <span className="clip-time-sep">-</span>
        <TimeInput
          seconds={clip.outPoint}
          onChange={(v) => onUpdate({ outPoint: v })}
          max={maxDuration}
          label="النهاية"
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
          <span>النشر على تيليجرام</span>
        </label>
      </div>
      {clip.publishEnabled && (
        <div className="clip-item-publish-fields" onClick={(e) => e.stopPropagation()}>
          <div className="field-group">
            <label className="field-label">الوصف</label>
            <textarea
              className="text-input clip-caption-input"
              value={clip.caption}
              onChange={(e) => onUpdate({ caption: e.target.value })}
              placeholder="اتركه فارغا لاستخدام القالب"
              spellCheck={false}
            />
          </div>
          <div className="field-group">
            <label className="field-label">موعد النشر</label>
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
          {exportStatusLabel[clip.exportStatus] || clip.exportStatus}
        </div>
      )}
      {clip.exportStatus === "done" && (
        <div className="clip-export-status status-badge done">تم التصدير</div>
      )}
      {clip.exportStatus === "error" && (
        <div className="clip-export-status status-badge error">فشل التصدير</div>
      )}
    </div>
  );
}

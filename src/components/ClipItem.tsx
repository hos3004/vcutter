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
    </div>
  );
}

import type { Clip } from "../types";
import ClipItem from "./ClipItem";

interface ClipListProps {
  clips: Clip[];
  selectedClipId: string | null;
  maxDuration: number;
  precise?: boolean;
  onSelectClip: (id: string) => void;
  onUpdateClip: (id: string, updates: Partial<Clip>) => void;
  onRemoveClip: (id: string) => void;
  onAddClip: () => void;
}

export default function ClipList({
  clips,
  selectedClipId,
  maxDuration,
  precise = false,
  onSelectClip,
  onUpdateClip,
  onRemoveClip,
  onAddClip,
}: ClipListProps) {
  return (
    <div className="clip-list">
      <div className="clip-list-header">
        <span className="clip-list-title">Clips</span>
        <button className="btn btn-small btn-primary" onClick={onAddClip}>
          + Add
        </button>
      </div>
      <div className="clip-list-items">
        {clips.length === 0 ? (
          <div className="clip-list-empty">No clips yet. Click + Add to create one.</div>
        ) : (
          clips.map((clip) => (
            <ClipItem
              key={clip.id}
              clip={clip}
              isSelected={clip.id === selectedClipId}
              maxDuration={maxDuration}
              precise={precise}
              onSelect={() => onSelectClip(clip.id)}
              onUpdate={(updates) => onUpdateClip(clip.id, updates)}
              onRemove={() => onRemoveClip(clip.id)}
            />
          ))
        )}
      </div>
    </div>
  );
}

import type { SourceVideo } from "../types";

interface SourceVideoListProps {
  sources: SourceVideo[];
  currentIndex: number;
  onSwitch: (index: number) => void;
  onRemove: (index: number) => void;
  onAdd: () => void;
}

export default function SourceVideoList({
  sources,
  currentIndex,
  onSwitch,
  onRemove,
  onAdd,
}: SourceVideoListProps) {
  return (
    <div className="source-video-list">
      <div className="source-video-list-header">
        <span className="source-video-list-title">Source Videos</span>
        <button className="btn btn-small btn-primary" onClick={onAdd}>
          + Add
        </button>
      </div>
      <div className="source-video-items">
        {sources.length === 0 ? (
          <div className="source-video-empty">No source videos</div>
        ) : (
          sources.map((sv, idx) => (
            <div
              key={idx}
              className={`source-video-item ${idx === currentIndex ? "selected" : ""}`}
              onClick={() => onSwitch(idx)}
            >
              <div className="source-video-item-info">
                <span className="source-video-item-name">
                  {sv.video.path.split(/[\\/]/).pop()}
                </span>
                <span className="source-video-item-meta">
                  {sv.clips.length} clip{sv.clips.length !== 1 ? "s" : ""}
                </span>
              </div>
              {sources.length > 1 && (
                <button
                  className="source-video-remove-btn"
                  onClick={(e) => { e.stopPropagation(); onRemove(idx); }}
                  title="Remove source video"
                >
                  &times;
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

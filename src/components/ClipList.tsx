import { useState } from "react";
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
  const [showCaptionTemplate, setShowCaptionTemplate] = useState(false);
  const [captionTemplate, setCaptionTemplate] = useState("{clipName}");

  const handleApplyCaptionTemplate = () => {
    clips.forEach((clip) => {
      const caption = captionTemplate
        .replace("{clipName}", clip.name)
        .replace("{date}", new Date().toLocaleDateString())
        .replace("{time}", new Date().toLocaleTimeString());
      onUpdateClip(clip.id, { caption });
    });
    setShowCaptionTemplate(false);
  };

  return (
    <div className="clip-list">
      <div className="clip-list-header">
        <span className="clip-list-title">المقاطع</span>
        <div className="clip-list-actions">
          {clips.length > 0 && (
            <button
              className="btn btn-small btn-secondary"
              onClick={() => setShowCaptionTemplate(!showCaptionTemplate)}
              title="تطبيق قالب الوصف على كل المقاطع"
            >
              الأوصاف
            </button>
          )}
          <button className="btn btn-small btn-primary" onClick={onAddClip}>
            + إضافة
          </button>
        </div>
      </div>
      {showCaptionTemplate && (
        <div className="clip-caption-template">
          <textarea
            className="text-input clip-caption-input"
            value={captionTemplate}
            onChange={(e) => setCaptionTemplate(e.target.value)}
            placeholder="{clipName} - {date} {time}"
            spellCheck={false}
          />
          <div className="clip-caption-template-actions">
            <span className="field-label">المتاح: {"{clipName}"} {"{date}"} {"{time}"}</span>
            <div>
              <button className="btn btn-small btn-primary" onClick={handleApplyCaptionTemplate}>
                تطبيق على الكل
              </button>
              <button className="btn btn-small btn-secondary" onClick={() => setShowCaptionTemplate(false)} style={{ marginLeft: "0.25rem" }}>
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}
      <div className="clip-list-items">
        {clips.length === 0 ? (
          <div className="clip-list-empty">لا توجد مقاطع بعد. اضغط + إضافة لإنشاء مقطع.</div>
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

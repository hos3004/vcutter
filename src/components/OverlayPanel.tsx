import type { OverlaySettings } from "../types";
import FilePicker from "./FilePicker";
import { WATAN_LOGO_PATH } from "../constants/overlays";

interface OverlayPanelProps {
  overlay: OverlaySettings;
  introPath: string;
  outroPath: string;
  onOverlayChange: (overlay: OverlaySettings) => void;
  onIntroPathChange: (path: string) => void;
  onOutroPathChange: (path: string) => void;
}

export default function OverlayPanel({
  overlay,
  introPath,
  outroPath,
  onOverlayChange,
  onIntroPathChange,
  onOutroPathChange,
}: OverlayPanelProps) {
  const selectWatanLogo = () => {
    onOverlayChange({
      ...overlay,
      logoEnabled: true,
      logoPath: WATAN_LOGO_PATH,
      logoPreset: "watan",
    });
  };

  return (
    <div className="overlay-panel">
      <div className="overlay-section">
        <h3 className="overlay-section-title">اللوجو</h3>
        <button
          type="button"
          className={`watan-logo-button ${overlay.logoPreset === "watan" ? "active" : ""}`}
          onClick={selectWatanLogo}
          title="لوجو وطن"
          aria-label="لوجو وطن"
        >
          <span className="watan-logo-mark">و</span>
          <span>وطن</span>
        </button>
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={overlay.logoEnabled}
            onChange={(e) => onOverlayChange({ ...overlay, logoEnabled: e.target.checked })}
          />
          <span>تفعيل اللوجو على الفيديو</span>
        </label>
        {overlay.logoEnabled && (
          <div className="overlay-fields">
            <FilePicker
              label="ملف اللوجو"
              value={overlay.logoPath}
              onChange={(path) => onOverlayChange({ ...overlay, logoPath: path, logoPreset: "" })}
              filters={[{ name: "صور", extensions: ["png", "jpg", "jpeg"] }]}
            />
          </div>
        )}
      </div>

      <div className="overlay-section">
        <h3 className="overlay-section-title">نص على الفيديو</h3>
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={overlay.textEnabled}
            onChange={(e) => onOverlayChange({ ...overlay, textEnabled: e.target.checked })}
          />
          <span>تفعيل النص على الفيديو</span>
        </label>
        {overlay.textEnabled && (
          <div className="overlay-fields">
            <div className="field-group">
              <label className="field-label">النص</label>
              <input
                type="text"
                className="text-input"
                value={overlay.text}
                onChange={(e) => onOverlayChange({ ...overlay, text: e.target.value })}
                placeholder="اكتب النص هنا"
                spellCheck={false}
              />
            </div>
            <div className="field-group">
              <label className="field-label">حجم الخط</label>
              <input
                type="number"
                className="text-input"
                value={overlay.fontSize}
                onChange={(e) =>
                  onOverlayChange({ ...overlay, fontSize: Math.max(8, parseInt(e.target.value) || 24) })
                }
                min={8}
                max={200}
              />
            </div>
            <div className="field-group">
              <label className="field-label">اللون</label>
              <input
                type="text"
                className="text-input"
                value={overlay.fontColor}
                onChange={(e) => onOverlayChange({ ...overlay, fontColor: e.target.value })}
                placeholder="white, #FFFFFF"
                spellCheck={false}
              />
            </div>
          </div>
        )}
      </div>

      <div className="overlay-section">
        <h3 className="overlay-section-title">الانترو / الاوترو</h3>
        <FilePicker
          label="فيديو الانترو اختياري"
          value={introPath}
          onChange={onIntroPathChange}
          filters={[{ name: "فيديوهات", extensions: ["mp4", "mov", "avi", "mkv"] }]}
        />
        <div style={{ height: "0.5rem" }} />
        <FilePicker
          label="فيديو الاوترو اختياري"
          value={outroPath}
          onChange={onOutroPathChange}
          filters={[{ name: "فيديوهات", extensions: ["mp4", "mov", "avi", "mkv"] }]}
        />
      </div>
    </div>
  );
}

import type { OverlaySettings } from "../types";
import FilePicker from "./FilePicker";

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
  return (
    <div className="overlay-panel">
      <div className="overlay-section">
        <h3 className="overlay-section-title">Logo Overlay</h3>
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={overlay.logoEnabled}
            onChange={(e) => onOverlayChange({ ...overlay, logoEnabled: e.target.checked })}
          />
          <span>Enable logo overlay</span>
        </label>
        {overlay.logoEnabled && (
          <div className="overlay-fields">
            <FilePicker
              label="Logo PNG"
              value={overlay.logoPath}
              onChange={(path) => onOverlayChange({ ...overlay, logoPath: path })}
              filters={[{ name: "Images", extensions: ["png", "jpg", "jpeg"] }]}
            />
          </div>
        )}
      </div>

      <div className="overlay-section">
        <h3 className="overlay-section-title">Text Overlay</h3>
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={overlay.textEnabled}
            onChange={(e) => onOverlayChange({ ...overlay, textEnabled: e.target.checked })}
          />
          <span>Enable text overlay</span>
        </label>
        {overlay.textEnabled && (
          <div className="overlay-fields">
            <div className="field-group">
              <label className="field-label">Text</label>
              <input
                type="text"
                className="text-input"
                value={overlay.text}
                onChange={(e) => onOverlayChange({ ...overlay, text: e.target.value })}
                placeholder="Enter overlay text"
                spellCheck={false}
              />
            </div>
            <div className="field-group">
              <label className="field-label">Font size</label>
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
              <label className="field-label">Color</label>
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
        <h3 className="overlay-section-title">Intro / Outro</h3>
        <FilePicker
          label="Intro video (optional)"
          value={introPath}
          onChange={onIntroPathChange}
          filters={[{ name: "Videos", extensions: ["mp4", "mov", "avi", "mkv"] }]}
        />
        <div style={{ height: "0.5rem" }} />
        <FilePicker
          label="Outro video (optional)"
          value={outroPath}
          onChange={onOutroPathChange}
          filters={[{ name: "Videos", extensions: ["mp4", "mov", "avi", "mkv"] }]}
        />
      </div>
    </div>
  );
}

import { useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { importVideoFile, probeVideo } from "../commands/video";
import { useProject } from "../store/projectStore";
import vcutterLogo from "../assets/vcutter-logo.png";
import { isTauriRuntime } from "../runtime";

interface WelcomeViewProps {
  onVideoImported: () => void;
}

export default function WelcomeView({ onVideoImported }: WelcomeViewProps) {
  const { addSourceVideo, sourceVideos } = useProject();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleImport = async () => {
    setError("");
    try {
      if (!isTauriRuntime()) {
        const input = document.createElement("input");
        input.type = "file";
        input.accept = ".mp4,.mov,.avi,.mkv,.webm,.wmv,video/*";
        const file = await new Promise<File | null>((resolve) => {
          input.onchange = () => resolve(input.files?.[0] || null);
          input.click();
        });
        if (!file) return;

        setLoading(true);
        const info = await importVideoFile(file);
        addSourceVideo(info);
        onVideoImported();
        return;
      }

      const result = await open({
        multiple: false,
        filters: [
          { name: "فيديوهات", extensions: ["mp4", "mov", "avi", "mkv", "webm", "wmv"] },
        ],
      });
      if (!result) return;

      setLoading(true);
      const info = await probeVideo(result as string);
      addSourceVideo(info);
      onVideoImported();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  const hasExisting = sourceVideos.length > 0;

  return (
    <div className="view-container welcome-view">
      <div className="import-panel">
        <div className="import-panel-icon">
          <img src={vcutterLogo} alt="" />
        </div>
        <div className="import-panel-title">
          {hasExisting ? "إضافة فيديو آخر" : "استيراد فيديو"}
        </div>
        <div className="import-panel-description">
          {hasExisting
            ? "استورد ملف فيديو إضافي لإنشاء مقاطع من مصدر جديد."
            : "اختر ملف فيديو للبدء. سيتم تحليل بياناته ثم يمكنك إنشاء المقاطع."}
        </div>
        <div className="import-panel-formats">
          الصيغ المدعومة: MP4, MOV, AVI, MKV, WEBM, WMV
        </div>
        <button className="btn btn-primary btn-large" onClick={handleImport} disabled={loading}>
          {loading ? (
            <span>جاري التحليل...</span>
          ) : (
            <span>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: "6px", verticalAlign: "middle" }}>
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="17 8 12 3 7 8" />
                <line x1="12" y1="3" x2="12" y2="15" />
              </svg>
              اختيار فيديو
            </span>
          )}
        </button>
        {error && <div className="error-message">{error}</div>}
      </div>
    </div>
  );
}

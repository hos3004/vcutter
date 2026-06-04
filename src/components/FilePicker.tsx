import { open } from "@tauri-apps/plugin-dialog";
import { importAssetFile } from "../commands/video";
import { isTauriRuntime } from "../runtime";

interface FileFilter {
  name: string;
  extensions: string[];
}

interface FilePickerProps {
  label: string;
  value: string;
  onChange: (path: string) => void;
  filters?: FileFilter[];
}

export default function FilePicker({ label, value, onChange, filters }: FilePickerProps) {
  const handlePick = async () => {
    try {
      if (!isTauriRuntime()) {
        const input = document.createElement("input");
        input.type = "file";
        if (filters?.[0]?.extensions?.length) {
          input.accept = filters[0].extensions.map((extension) => `.${extension}`).join(",");
        }
        const file = await new Promise<File | null>((resolve) => {
          input.onchange = () => resolve(input.files?.[0] || null);
          input.click();
        });
        if (!file) return;
        onChange(await importAssetFile(file));
        return;
      }

      const result = await open({
        multiple: false,
        filters: filters || [{ name: "كل الملفات", extensions: ["*"] }],
      });
      if (result) {
        onChange(result as string);
      }
    } catch (err) {
      console.error("File picker error:", err);
    }
  };

  return (
    <div className="file-picker">
      <span className="field-label">{label}</span>
      <div className="file-picker-row">
        <input
          type="text"
          className="text-input file-picker-input"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="اضغط اختيار لتحديد الملف..."
          spellCheck={false}
          readOnly
        />
        <button className="btn btn-secondary btn-small" onClick={handlePick}>
          اختيار
        </button>
      </div>
    </div>
  );
}

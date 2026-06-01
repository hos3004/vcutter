import { open } from "@tauri-apps/plugin-dialog";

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
      const result = await open({
        multiple: false,
        filters: filters || [{ name: "All Files", extensions: ["*"] }],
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
          placeholder="Click Browse to select..."
          spellCheck={false}
          readOnly
        />
        <button className="btn btn-secondary btn-small" onClick={handlePick}>
          Browse
        </button>
      </div>
    </div>
  );
}

import { formatTime, formatTimePrecise, parseTime } from "../utils/time";

interface TimeInputProps {
  seconds: number;
  onChange: (seconds: number) => void;
  max?: number;
  label?: string;
  precise?: boolean;
}

export default function TimeInput({ seconds, onChange, max, label, precise = false }: TimeInputProps) {
  const display = precise ? formatTimePrecise(seconds) : formatTime(seconds);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const parsed = parseTime(e.target.value);
    if (!isNaN(parsed) && parsed >= 0) {
      if (max !== undefined) {
        onChange(Math.min(parsed, max));
      } else {
        onChange(parsed);
      }
    }
  };

  return (
    <div className="time-input-container">
      {label && <label className="time-input-label">{label}</label>}
      <input
        type="text"
        className="time-input"
        value={display}
        onChange={handleChange}
        spellCheck={false}
      />
    </div>
  );
}

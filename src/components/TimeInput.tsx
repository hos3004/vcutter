import { useEffect, useState } from "react";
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
  const [draft, setDraft] = useState(display);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(display);
    }
  }, [display, focused]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setDraft(value);

    const parsed = parseTime(value);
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
        dir="ltr"
        inputMode="numeric"
        value={focused ? draft : display}
        onChange={handleChange}
        onFocus={() => {
          setFocused(true);
          setDraft(display);
        }}
        onBlur={() => {
          setFocused(false);
          setDraft(display);
        }}
        spellCheck={false}
      />
    </div>
  );
}

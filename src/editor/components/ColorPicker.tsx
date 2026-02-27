import { useCallback } from "react";

// ─── ColorPicker — color input with preview swatch ───────────────────────────

export interface ColorPickerProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  mixed?: boolean;
}

export function ColorPicker({ label, value, onChange, mixed = false }: ColorPickerProps) {
  const handleInput = useCallback(
    (e: React.FormEvent<HTMLInputElement>) => {
      onChange((e.target as HTMLInputElement).value);
    },
    [onChange],
  );

  return (
    <div className="inspector-color-picker">
      <span className="inspector-color-label">{label}</span>
      <div className="inspector-color-swatch-wrapper">
        <div
          className="inspector-color-swatch"
          style={{ background: mixed ? "#444" : value }}
        />
        <input
          type="color"
          className="inspector-color-input"
          value={mixed ? "#000000" : value}
          onInput={handleInput}
          disabled={mixed}
        />
      </div>
      <span className="inspector-color-hex">{mixed ? "\u2014" : value}</span>
    </div>
  );
}

import { useCallback } from "react";

// ─── Slider — labeled range input with current value display ─────────────────

export interface SliderProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  mixed?: boolean;
}

export function Slider({
  label,
  value,
  onChange,
  min = 0,
  max = 1,
  step = 0.01,
  mixed = false,
}: SliderProps) {
  const handleInput = useCallback(
    (e: React.FormEvent<HTMLInputElement>) => {
      onChange(parseFloat((e.target as HTMLInputElement).value));
    },
    [onChange],
  );

  return (
    <div className="inspector-slider">
      <span className="inspector-slider-label">{label}</span>
      <input
        type="range"
        className="inspector-slider-range"
        value={mixed ? (max - min) / 2 + min : value}
        min={min}
        max={max}
        step={step}
        onInput={handleInput}
        disabled={mixed}
      />
      <span className="inspector-slider-value">
        {mixed ? "\u2014" : value.toFixed(2)}
      </span>
    </div>
  );
}

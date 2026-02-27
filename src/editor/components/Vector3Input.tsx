import { useCallback } from "react";
import { NumberInput } from "./NumberInput";

// ─── Vector3Input — three number inputs with colored XYZ labels ──────────────

export interface Vector3InputProps {
  label: string;
  value: [number, number, number];
  onChange: (value: [number, number, number]) => void;
  step?: number;
  /** When true, each component shows "—" (multi-select with mixed values). */
  mixed?: [boolean, boolean, boolean];
}

const AXIS_COLORS = ["#ff4444", "#44cc44", "#4488ff"] as const; // X=red, Y=green, Z=blue
const AXIS_LABELS = ["X", "Y", "Z"] as const;

export function Vector3Input({
  label,
  value,
  onChange,
  step = 0.1,
  mixed,
}: Vector3InputProps) {
  const handleChange = useCallback(
    (axis: 0 | 1 | 2, v: number) => {
      const next: [number, number, number] = [...value];
      next[axis] = v;
      onChange(next);
    },
    [value, onChange],
  );

  return (
    <div className="inspector-vector3">
      <span className="inspector-vector3-label">{label}</span>
      <div className="inspector-vector3-fields">
        {([0, 1, 2] as const).map((axis) => (
          <NumberInput
            key={axis}
            label={AXIS_LABELS[axis]}
            labelColor={AXIS_COLORS[axis]}
            value={value[axis]}
            onChange={(v) => handleChange(axis, v)}
            step={step}
            mixed={mixed?.[axis]}
          />
        ))}
      </div>
    </div>
  );
}

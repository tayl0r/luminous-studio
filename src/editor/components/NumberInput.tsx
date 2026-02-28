import { useRef, useCallback } from "react";

// ─── NumberInput — labeled number input with click-and-drag scrubbing ────────

export interface NumberInputProps {
  label?: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  /** When set, overrides both sensitivity and rounding increment during drag scrubbing */
  snapStep?: number;
  /** CSS color for the label */
  labelColor?: string;
  /** Fixed width in px for the label (overrides default 12px) */
  labelWidth?: number;
  /** Display "—" and disable when mixed values in multi-select */
  mixed?: boolean;
}

export function NumberInput({
  label,
  value,
  onChange,
  min,
  max,
  step = 0.1,
  snapStep,
  labelColor,
  labelWidth,
  mixed = false,
}: NumberInputProps) {
  const dragStartRef = useRef<{ startX: number; startValue: number } | null>(null);
  const labelRef = useRef<HTMLSpanElement>(null);

  const clamp = useCallback(
    (v: number): number => {
      let clamped = v;
      if (min !== undefined) clamped = Math.max(min, clamped);
      if (max !== undefined) clamped = Math.min(max, clamped);
      return clamped;
    },
    [min, max],
  );

  // ── Drag-to-scrub on the label ──────────────────────────────────────
  const handleLabelPointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (mixed) return;
      e.preventDefault();
      const el = labelRef.current;
      if (!el) return;

      el.setPointerCapture(e.pointerId);
      dragStartRef.current = { startX: e.clientX, startValue: value };
    },
    [value, mixed],
  );

  const handleLabelPointerMove = useCallback(
    (e: React.PointerEvent) => {
      const drag = dragStartRef.current;
      if (!drag) return;

      const dx = e.clientX - drag.startX;
      const effectiveStep = snapStep ?? step;
      const sensitivity = effectiveStep;
      const newValue = clamp(
        Math.round((drag.startValue + dx * sensitivity) / effectiveStep) * effectiveStep,
      );
      onChange(newValue);
    },
    [onChange, step, snapStep, clamp],
  );

  const handleLabelPointerUp = useCallback(
    (e: React.PointerEvent) => {
      if (!dragStartRef.current) return;
      dragStartRef.current = null;
      const el = labelRef.current;
      if (el) el.releasePointerCapture(e.pointerId);
    },
    [],
  );

  // ── Keyboard / text input ───────────────────────────────────────────
  const handleInput = useCallback(
    (e: React.FormEvent<HTMLInputElement>) => {
      const raw = (e.target as HTMLInputElement).value;
      const parsed = parseFloat(raw);
      if (!isNaN(parsed)) {
        onChange(clamp(parsed));
      }
    },
    [onChange, clamp],
  );

  return (
    <div className="inspector-number-input">
      {label && (
        <span
          ref={labelRef}
          className="inspector-number-label"
          style={{
            color: labelColor,
            cursor: mixed ? "default" : "ew-resize",
            ...(labelWidth !== undefined && { width: labelWidth, textAlign: "left" as const }),
          }}
          onPointerDown={handleLabelPointerDown}
          onPointerMove={handleLabelPointerMove}
          onPointerUp={handleLabelPointerUp}
        >
          {label}
        </span>
      )}
      <input
        type="number"
        className="inspector-number-field"
        value={mixed ? "" : value}
        placeholder={mixed ? "\u2014" : undefined}
        min={min}
        max={max}
        step={snapStep ?? step}
        onInput={handleInput}
        disabled={mixed}
      />
    </div>
  );
}

// src/components/Fields.tsx
import { useEffect, useState } from 'react';
import { useStore } from '../store';
import type { Vec3 } from '../types';

/** Number input that keeps a local draft while typing and checkpoints undo on focus. */
export function NumField({
  label,
  value,
  step = 0.05,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  step?: number;
  min?: number;
  max?: number;
  onChange: (v: number) => void;
}) {
  const [draft, setDraft] = useState(String(Number(value.toFixed(3))));
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setDraft(String(Number(value.toFixed(3))));
  }, [value, focused]);
  return (
    <label className="num">
      <span>{label}</span>
      <input
        type="number"
        value={draft}
        step={step}
        min={min}
        max={max}
        onFocus={() => {
          setFocused(true);
          useStore.getState().checkpoint();
        }}
        onBlur={() => setFocused(false)}
        onChange={(e) => {
          setDraft(e.target.value);
          let v = parseFloat(e.target.value);
          if (!Number.isFinite(v)) return;
          if (min !== undefined) v = Math.max(min, v);
          if (max !== undefined) v = Math.min(max, v);
          onChange(v);
        }}
      />
    </label>
  );
}

export function Vec3Field({ label, value, onChange, step = 0.05 }: { label: string; value: Vec3; onChange: (v: Vec3) => void; step?: number }) {
  const set = (i: 0 | 1 | 2) => (v: number) => {
    const next: Vec3 = [...value];
    next[i] = v;
    onChange(next);
  };
  return (
    <div className="vec3">
      <div className="field-label">{label}</div>
      <div className="vec3-row">
        <NumField label="X" value={value[0]} step={step} onChange={set(0)} />
        <NumField label="Y" value={value[1]} step={step} min={0} onChange={set(1)} />
        <NumField label="Z" value={value[2]} step={step} onChange={set(2)} />
      </div>
    </div>
  );
}

export function TextField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="text">
      <span>{label}</span>
      <input type="text" value={value} maxLength={120} onFocus={() => useStore.getState().checkpoint()} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

export function SelectField<T extends string>({
  label,
  value,
  options,
  onChange,
  format,
}: {
  label: string;
  value: T;
  options: readonly T[];
  onChange: (v: T) => void;
  format?: (v: T) => string;
}) {
  return (
    <label className="text">
      <span>{label}</span>
      <select
        value={value}
        onChange={(e) => {
          useStore.getState().checkpoint();
          onChange(e.target.value as T);
        }}
      >
        {options.map((o) => (
          <option key={o} value={o}>
            {format ? format(o) : o}
          </option>
        ))}
      </select>
    </label>
  );
}

export function RangeField({
  label,
  value,
  min,
  max,
  step,
  unit,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="range">
      <span>
        {label} <b>{Number(value.toFixed(2))}{unit}</b>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onPointerDown={() => useStore.getState().checkpoint()}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
}

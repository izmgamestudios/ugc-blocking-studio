// src/lib/math.ts
import type { Vec3 } from '../types';

export const uid = (prefix = 'e'): string =>
  `${prefix}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`;

export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
export const len = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);
export const norm = (a: Vec3): Vec3 => {
  const l = len(a) || 1;
  return scale(a, 1 / l);
};
export const flatDist = (a: Vec3, b: Vec3): number => Math.hypot(a[0] - b[0], a[2] - b[2]);

/** Rotate p around pivot about the Y axis, three.js convention (+a = counter-clockwise seen from above). */
export function rotY(p: Vec3, pivot: Vec3, a: number): Vec3 {
  const dx = p[0] - pivot[0];
  const dz = p[2] - pivot[2];
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [pivot[0] + dx * c + dz * s, p[1], pivot[2] - dx * s + dz * c];
}

export const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));
export const roundTo = (v: number, step: number): number => (step > 0 ? Math.round(v / step) * step : v);
export const toDeg = (r: number): number => (r * 180) / Math.PI;
export const toRad = (d: number): number => (d * Math.PI) / 180;
export const fix = (v: number, digits = 3): number => Number(v.toFixed(digits));

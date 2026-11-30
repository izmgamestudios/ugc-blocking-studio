// src/lib/lens.ts
import type { Aspect, ShotSize } from '../types';

export const ASPECTS: Aspect[] = ['9:16', '16:9', '1:1', '4:5'];

export const aspectRatio = (a: Aspect): number =>
  ({ '9:16': 9 / 16, '16:9': 16 / 9, '1:1': 1, '4:5': 4 / 5 })[a];

/** CSS aspect-ratio string, e.g. "9 / 16". */
export const aspectCss = (a: Aspect): string => a.replace(':', ' / ');

/** Full-frame equivalent sensor: the 36 mm side maps to the frame's long side. */
export function sensorSize(a: Aspect): { w: number; h: number } {
  const r = aspectRatio(a);
  return r < 1 ? { w: 36 * r, h: 36 } : { w: 36, h: 36 / r };
}

export const vFovRad = (focalMm: number, a: Aspect): number => 2 * Math.atan(sensorSize(a).h / (2 * focalMm));
export const hFovRad = (focalMm: number, a: Aspect): number => 2 * Math.atan(sensorSize(a).w / (2 * focalMm));
export const vFovDeg = (focalMm: number, a: Aspect): number => (vFovRad(focalMm, a) * 180) / Math.PI;

/** Camera-to-subject distance that fits a frame of `frameHeight` meters vertically. */
export const distanceForFrame = (frameHeight: number, focalMm: number, a: Aspect): number =>
  frameHeight / (2 * Math.tan(vFovRad(focalMm, a) / 2));

export const SHOT_SIZES: ShotSize[] = ['EWS', 'WS', 'MS', 'MCU', 'CU', 'ECU', 'INSERT', 'OVERHEAD'];

/** Vertical frame coverage per shot size, in meters (person ≈ 1.7 m). */
export const SHOT_FRAME_HEIGHT: Record<ShotSize, number> = {
  EWS: 6,
  WS: 3,
  MS: 1.3,
  MCU: 0.85,
  CU: 0.45,
  ECU: 0.2,
  INSERT: 0.35,
  OVERHEAD: 1.2,
};

export const SHOT_SIZE_LABEL: Record<ShotSize, string> = {
  EWS: 'Extreme wide',
  WS: 'Wide',
  MS: 'Medium',
  MCU: 'Medium close-up',
  CU: 'Close-up',
  ECU: 'Extreme close-up',
  INSERT: 'Insert',
  OVERHEAD: 'Overhead / top-down',
};

export const FOCAL_PRESETS = [16, 24, 35, 50, 85, 100];

export function suggestSize(focalMm: number): ShotSize {
  if (focalMm < 28) return 'WS';
  if (focalMm < 45) return 'MS';
  if (focalMm < 70) return 'MCU';
  return 'CU';
}

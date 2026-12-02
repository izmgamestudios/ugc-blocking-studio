// src/media/sync.ts
// Pure timing and pixel helpers for media layers (no DOM), shared by the compositor and tests.
import type { MediaLayer } from './types';

export const isLive = (l: Pick<MediaLayer, 'kind'>): boolean => l.kind !== 'file';

/**
 * Where a layer is at timeline second `t`: hidden outside [start, start + duration),
 * otherwise the media time to seek/play (trimIn + offset). Live layers are always visible.
 */
export function layerTimeAt(l: Pick<MediaLayer, 'kind' | 'start' | 'trimIn' | 'duration' | 'visible'>, t: number): { visible: boolean; time: number } {
  if (!l.visible) return { visible: false, time: 0 };
  if (isLive(l)) return { visible: true, time: 0 };
  const local = t - l.start;
  if (local < 0 || local >= l.duration) return { visible: false, time: 0 };
  return { visible: true, time: l.trimIn + local };
}

/** Re-seek a playing video only when it drifts further than this from the timeline. */
export const DRIFT_TOLERANCE_S = 0.15;

export const needsSeek = (current: number, wanted: number, playing: boolean): boolean =>
  playing ? Math.abs(current - wanted) > DRIFT_TOLERANCE_S : Math.abs(current - wanted) > 1 / 60;

export function hexToRgb(hex: string): [number, number, number] {
  const h = /^#?([0-9a-f]{6})$/i.exec(hex.trim())?.[1] ?? '00b140';
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

/**
 * In-place chroma key on RGBA pixels. Distance is measured in the CbCr plane (brightness-independent,
 * so shadows on the screen still key out); alpha ramps from 0 at `similarity` to 1 at
 * `similarity + smoothness`; `spill` pulls the key hue out of kept edge pixels.
 */
export function chromaKeyPixels(data: Uint8ClampedArray, keyHex: string, similarity: number, smoothness: number, spill: number): void {
  const [kr, kg, kb] = hexToRgb(keyHex);
  const kcb = -0.168736 * kr - 0.331264 * kg + 0.5 * kb;
  const kcr = 0.5 * kr - 0.418688 * kg - 0.081312 * kb;
  const lo = similarity * 255 * 0.5;
  const hi = lo + Math.max(1e-3, smoothness * 255 * 0.5);
  const keyIsGreen = kg >= kr && kg >= kb;
  const keyIsBlue = kb > kg && kb >= kr;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const cb = -0.168736 * r - 0.331264 * g + 0.5 * b;
    const cr = 0.5 * r - 0.418688 * g - 0.081312 * b;
    const d = Math.hypot(cb - kcb, cr - kcr);
    const a = d <= lo ? 0 : d >= hi ? 1 : (d - lo) / (hi - lo);
    data[i + 3] = Math.round(data[i + 3] * a);
    if (a > 0 && spill > 0) {
      if (keyIsGreen) {
        const cap = (r + b) / 2;
        if (g > cap) data[i + 1] = Math.round(g - (g - cap) * spill);
      } else if (keyIsBlue) {
        const cap = (r + g) / 2;
        if (b > cap) data[i + 2] = Math.round(b - (b - cap) * spill);
      }
    }
  }
}

/** Segmentation confidence (0–1 per pixel) → alpha channel of an RGBA buffer, with a soft band. */
export function confidenceToAlpha(conf: Float32Array, out: Uint8ClampedArray, threshold: number, band = 0.15): void {
  const lo = Math.max(0, threshold - band / 2);
  const hi = Math.min(1, threshold + band / 2);
  for (let i = 0; i < conf.length; i++) {
    const c = conf[i];
    const a = c <= lo ? 0 : c >= hi ? 1 : (c - lo) / (hi - lo);
    const j = i * 4;
    out[j] = 255;
    out[j + 1] = 255;
    out[j + 2] = 255;
    out[j + 3] = Math.round(a * 255);
  }
}

/** Format seconds as m:ss.s for clip labels. */
export const fmtTime = (s: number): string => {
  const m = Math.floor(s / 60);
  return `${m}:${(s - m * 60).toFixed(1).padStart(4, '0')}`;
};

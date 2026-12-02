// src/media/sync.test.ts
import { describe, expect, it } from 'vitest';
import { chromaKeyPixels, confidenceToAlpha, hexToRgb, layerTimeAt, needsSeek } from './sync';

const clip = { kind: 'file' as const, start: 2, trimIn: 1, duration: 3, visible: true };

describe('media layer timing', () => {
  it('maps timeline time to media time inside [start, start + duration)', () => {
    expect(layerTimeAt(clip, 1.9).visible).toBe(false);
    expect(layerTimeAt(clip, 2)).toEqual({ visible: true, time: 1 });
    expect(layerTimeAt(clip, 4.5)).toEqual({ visible: true, time: 3.5 });
    expect(layerTimeAt(clip, 5).visible).toBe(false);
  });

  it('keeps live layers always visible, hidden layers never', () => {
    expect(layerTimeAt({ ...clip, kind: 'phone' }, 99).visible).toBe(true);
    expect(layerTimeAt({ ...clip, visible: false }, 3).visible).toBe(false);
  });

  it('tolerates small drift while playing, seeks exactly when paused', () => {
    expect(needsSeek(1.0, 1.1, true)).toBe(false);
    expect(needsSeek(1.0, 1.3, true)).toBe(true);
    expect(needsSeek(1.0, 1.05, false)).toBe(true);
  });
});

describe('chroma key', () => {
  const px = (...rgba: number[][]) => new Uint8ClampedArray(rgba.flat());

  it('removes the key colour and keeps skin, white and dark grey', () => {
    const data = px([0, 177, 64, 255], [224, 172, 140, 255], [255, 255, 255, 255], [40, 40, 40, 255]);
    chromaKeyPixels(data, '#00b140', 0.32, 0.12, 0);
    expect(data[3]).toBe(0);
    expect(data[7]).toBe(255);
    expect(data[11]).toBe(255);
    expect(data[15]).toBe(255);
  });

  it('also keys a shadowed (darker) green screen', () => {
    const data = px([0, 90, 32, 255]);
    chromaKeyPixels(data, '#00b140', 0.32, 0.12, 0);
    expect(data[3]).toBeLessThan(128);
  });

  it('pulls green spill out of kept pixels', () => {
    const data = px([150, 200, 140, 255]);
    chromaKeyPixels(data, '#00b140', 0.05, 0.05, 1);
    expect(data[3]).toBe(255);
    expect(data[1]).toBeLessThanOrEqual(145);
  });

  it('parses colours and falls back to broadcast green', () => {
    expect(hexToRgb('#00ff00')).toEqual([0, 255, 0]);
    expect(hexToRgb('nope')).toEqual([0, 177, 64]);
  });
});

describe('segmentation mask', () => {
  it('turns confidence into alpha with a soft band around the threshold', () => {
    const out = new Uint8ClampedArray(12);
    confidenceToAlpha(new Float32Array([0.1, 0.5, 0.9]), out, 0.5);
    expect(out[3]).toBe(0);
    expect(out[7]).toBeGreaterThan(100);
    expect(out[7]).toBeLessThan(160);
    expect(out[11]).toBe(255);
  });
});

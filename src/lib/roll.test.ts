// src/lib/roll.test.ts
import { describe, expect, it } from 'vitest';
import type { CameraEntity, CamKey, Shot } from '../types';
import { cameraRollRad } from './moves';
import { bakeKeys, evalKeys, evalShot, splitShot } from './shots';
import { TECHNIQUE_MAP, TECHNIQUES, type RecipeCtx } from './techniques';

const cam: CameraEntity = { id: 'c', type: 'camera', name: 'C', position: [0, 1.5, 3], target: [0, 1, 0], focalMm: 35, aspect: '9:16' };
const shot = (keyframes?: CamKey[]): Shot => ({ id: 's', cameraId: 'c', title: '', size: 'MS', move: 'static', amount: 0, duration: 4, notes: '', keyframes });
const ctx: RecipeCtx = { position: [2, 1.5, 4], target: [4, 0.9, 4], focalMm: 35, aspect: '9:16', maxY: 2.55 };

describe('camera roll', () => {
  it('defaults to 0 for cameras and keyframes saved before roll existed', () => {
    expect(evalShot(shot(), cam, 1).rollDeg).toBe(0);
    expect(evalKeys([{ t: 0, position: [0, 1, 0], target: [1, 1, 0], focalMm: 35 }], 0).rollDeg).toBe(0);
  });

  it("uses the camera's own roll for preset moves", () => {
    expect(evalShot(shot(), { ...cam, rollDeg: 12 }, 2).rollDeg).toBe(12);
  });

  it('eases roll between keyframes and holds it at the ends', () => {
    const k = (t: number, rollDeg: number): CamKey => ({ t, position: [0, 1, 3], target: [0, 1, 0], focalMm: 35, rollDeg });
    const keys = [k(0, -10), k(2, 10)];
    expect(evalKeys(keys, 0).rollDeg).toBe(-10);
    expect(evalKeys(keys, 1).rollDeg).toBeCloseTo(0, 9);
    expect(evalKeys(keys, 5).rollDeg).toBe(10);
  });

  it('survives baking and splitting', () => {
    const s = shot([
      { t: 0, position: [0, 1, 3], target: [0, 1, 0], focalMm: 35, rollDeg: -8 },
      { t: 4, position: [0, 1, 3], target: [0, 1, 0], focalMm: 35, rollDeg: 8 },
    ]);
    expect(bakeKeys(s, cam).map((k) => k.rollDeg)).toEqual([-8, 8]);
    const parts = splitShot(s, 2);
    expect(parts).not.toBeNull();
    const [a, b] = parts!;
    expect(evalShot(a, cam, a.duration).rollDeg).toBeCloseTo(0, 6);
    expect(evalShot(b, cam, 0).rollDeg).toBeCloseTo(0, 6);
  });

  it('maps positive (clockwise) roll to a negative three.js rotateZ', () => {
    expect(cameraRollRad(12)).toBeCloseTo((-12 * Math.PI) / 180, 12);
    expect(cameraRollRad()).toBe(-0);
  });
});

describe('Dutch techniques are now applicable', () => {
  it('Eğik Açı (s. 27) holds a steady roll', () => {
    const r = TECHNIQUE_MAP.dutch.recipe!(ctx);
    expect(r.keyframes).toHaveLength(1);
    expect(r.keyframes[0].rollDeg).toBe(12);
  });

  it('Açı Kaydırma (s. 99) swings the roll both ways', () => {
    const rolls = TECHNIQUE_MAP['canted-move'].recipe!(ctx).keyframes.map((k) => k.rollDeg ?? 0);
    expect(Math.min(...rolls)).toBeLessThan(0);
    expect(Math.max(...rolls)).toBeGreaterThan(0);
  });

  it('counts 27 applicable techniques out of 48', () => {
    expect(TECHNIQUES).toHaveLength(48);
    expect(TECHNIQUES.filter((t) => t.recipe)).toHaveLength(27);
  });
});

// src/lib/house.test.ts
import { describe, expect, it } from 'vitest';
import {
  activeRooms,
  containsPoint,
  diagonalFovDeg,
  findAngle,
  horizontalFov916Deg,
  house,
  rectArea,
} from './house';

describe('ugc-house.json integrity', () => {
  it('has 9 rooms with unique codes', () => {
    const codes = house.rooms.map((r) => r.code);
    expect(codes).toHaveLength(9);
    expect(new Set(codes).size).toBe(9);
  });

  it('has 27 camera angles, A/B/C per room, ids matching room codes', () => {
    const all = house.rooms.flatMap((r) => r.angles.map((a) => ({ room: r.code, ...a })));
    expect(all).toHaveLength(27);
    for (const r of house.rooms) {
      expect(r.angles.map((a) => a.letter)).toEqual(['A', 'B', 'C']);
      for (const a of r.angles) expect(a.id).toBe(`${r.code}-${a.letter}`);
    }
  });

  it('places every floor mark inside its own room', () => {
    for (const r of house.rooms) {
      for (const a of r.angles) {
        expect(containsPoint(r.rect, a.floorMark), `${a.id} outside ${r.code}`).toBe(true);
      }
    }
  });

  it('keeps room rect areas within 12% of the Set Bible m² values', () => {
    for (const r of house.rooms) {
      const ratio = rectArea(r.rect) / r.areaM2;
      expect(ratio, r.code).toBeGreaterThan(0.88);
      expect(ratio, r.code).toBeLessThan(1.12);
    }
  });

  // 0.02 m tolerance: coordinates are rounded to 2 decimals.
  it('keeps every room inside the house bounds', () => {
    const { w, h } = house.house.bounds;
    for (const r of house.rooms) {
      expect(r.rect.x + r.rect.w).toBeLessThanOrEqual(w + 0.02);
      expect(r.rect.y + r.rect.h).toBeLessThanOrEqual(h + 0.02);
    }
  });

  // Rooms and utility zones tile the plan; any overlap doubles walls in the 3D greybox.
  it('has no overlapping rooms or utility zones', () => {
    const all = [...house.rooms, ...house.house.utilityZones];
    const EPS = 0.005;
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        const a = all[i].rect;
        const b = all[j].rect;
        const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
        const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        expect(ox > EPS && oy > EPS, `${all[i].code} overlaps ${all[j].code}`).toBe(false);
      }
    }
  });
});

describe('MVP scope', () => {
  it('activates exactly the S1 hero sets: SL, MT, FS', () => {
    expect(activeRooms().map((r) => r.code).sort()).toEqual(['FS', 'MT', 'SL']);
  });

  it('finds an angle with its room', () => {
    const hit = findAngle('MT-C');
    expect(hit?.room.code).toBe('MT');
    expect(hit?.angle.overhead).toBe(true);
  });
});

describe('lens math', () => {
  it('matches known full-frame diagonal FOVs', () => {
    expect(diagonalFovDeg(24)).toBeCloseTo(84.1, 0);
    expect(diagonalFovDeg(35)).toBeCloseTo(63.4, 0);
    expect(diagonalFovDeg(50)).toBeCloseTo(46.8, 0);
  });

  it('gives a narrower horizontal FOV for 9:16 than the diagonal', () => {
    for (const f of [24, 35, 50]) expect(horizontalFov916Deg(f)).toBeLessThan(diagonalFovDeg(f));
    expect(horizontalFov916Deg(24)).toBeCloseTo(47.7, 0);
  });
});

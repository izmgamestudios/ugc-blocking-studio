// src/presets/ugcHouse.test.ts
import { describe, expect, it } from 'vitest';
import { house } from '../lib/house';
import { createUgcHouse, roomsFromSetBible } from './ugcHouse';

const rectOf = (r: { rect: { x: number; y: number; w: number; h: number } }) =>
  [r.rect.x, r.rect.y, r.rect.w, r.rect.h] as const;

describe('UGC House preset is generated from ugc-house.json', () => {
  it('creates one room per Set Bible room and utility zone, with identical rects', () => {
    const rooms = roomsFromSetBible();
    const expected = [...house.rooms, ...house.house.utilityZones];
    expect(rooms.map((r) => r.code)).toEqual(expected.map((r) => r.code));
    rooms.forEach((r, i) => expect(r.rect).toEqual(rectOf(expected[i])));
    expect(rooms.filter((r) => r.isSet).map((r) => r.code)).toEqual(house.rooms.map((r) => r.code));
  });

  it('builds A/B/C cameras for the S1 sets from the Set Bible angles, in Set Bible order', () => {
    const doc = createUgcHouse();
    const s1 = house.rooms.filter((r) => r.mvpSprint === 'S1');
    const angles = s1.flatMap((r) => r.angles);
    expect(doc.cameras.map((c) => c.name)).toEqual(angles.map((a) => a.id));
    for (const a of angles) {
      const cam = doc.cameras.find((c) => c.name === a.id)!;
      expect(cam.focalMm, a.id).toBe(a.lensMm35Equiv);
      expect(cam.aspect).toBe(house.lightStandard.camera.aspect);
      if (!a.overhead) {
        expect(cam.position[0], a.id).toBeCloseTo(a.floorMark.x, 5);
        expect(cam.position[2], a.id).toBeCloseTo(a.floorMark.y, 5);
        expect(cam.position[1], a.id).toBeCloseTo((a.heightCm ?? 120) / 100, 5);
      } else {
        expect(cam.position[1], a.id).toBeGreaterThan(cam.target[1]);
      }
    }
  });

  it('creates one shot per camera with sizes from the angle system', () => {
    const doc = createUgcHouse();
    expect(doc.shots).toHaveLength(doc.cameras.length);
    const sizes = doc.shots.map((s) => s.size);
    expect(sizes).toEqual(['WS', 'MS', 'OVERHEAD', 'WS', 'MS', 'OVERHEAD', 'WS', 'MS', 'OVERHEAD']);
  });

  it('takes the house light standard Kelvin values', () => {
    const doc = createUgcHouse();
    expect(doc.settings.houseKelvin).toBe(house.lightStandard.kelvin.key);
    expect(doc.settings.practicalKelvin).toBe(house.lightStandard.kelvin.practical);
    for (const l of doc.lights.filter((x) => x.role !== 'practical')) expect(l.kelvin).toBe(house.lightStandard.kelvin.key);
  });

  it('opens more sets when more sprints are passed', () => {
    const doc = createUgcHouse(['S1', 'S2', 'S3']);
    expect(doc.cameras).toHaveLength(27);
    expect(doc.shots.filter((s) => s.size === 'CU').length).toBeGreaterThan(0);
  });
});

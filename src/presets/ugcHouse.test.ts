// src/presets/ugcHouse.test.ts
import { describe, expect, it } from 'vitest';
import { house } from '../lib/house';
import { PRESET_MAP } from '../lib/library';
import { containsPoint } from '../lib/house';
import { createUgcHouse, practicalsFromSetBible, propsFromSetBible, roomsFromSetBible } from './ugcHouse';

const places = [...house.rooms, ...house.house.utilityZones];
const rectOfCode = (code: string) => places.find((p) => p.code === code)?.rect;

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

  it('the all-sets preset aims every camera inside its own room', () => {
    const doc = createUgcHouse(['S1', 'S2', 'S3']);
    expect(doc.cameras).toHaveLength(27);
    expect(doc.shots).toHaveLength(27);
    for (const c of doc.cameras) {
      const room = doc.rooms.find((r) => r.id === c.roomId)!;
      const [x, z, w, d] = room.rect;
      expect(c.position[0] >= x - 1e-6 && c.position[0] <= x + w + 1e-6 && c.position[2] >= z - 1e-6 && c.position[2] <= z + d + 1e-6, c.name).toBe(true);
    }
  });

  it('opens more sets when more sprints are passed', () => {
    const doc = createUgcHouse(['S1', 'S2', 'S3']);
    expect(doc.cameras).toHaveLength(27);
    expect(doc.shots.filter((s) => s.size === 'CU').length).toBeGreaterThan(0);
  });
});

describe('Set Bible props and practicals', () => {
  it('places every prop and practical inside the room it names', () => {
    for (const p of [...house.props, ...house.practicals]) {
      const rect = rectOfCode(p.room);
      expect(rect, `${p.room} unknown`).toBeDefined();
      expect(containsPoint(rect!, { x: p.x, y: p.y }), `${p.name ?? ('preset' in p ? p.preset : '')} outside ${p.room}`).toBe(true);
    }
  });

  it('uses only known library presets, and gives primitives a size', () => {
    for (const p of house.props) {
      if (p.preset) expect(PRESET_MAP[p.preset], p.preset).toBeDefined();
      else expect(p.kind && p.size, p.name).toBeTruthy();
    }
  });

  it('gives every S1 set a hero and a detail subject', () => {
    for (const r of house.rooms.filter((x) => x.mvpSprint === 'S1')) {
      const inRoom = house.props.filter((p) => p.room === r.code);
      expect(inRoom.some((p) => p.hero), `${r.code} hero`).toBe(true);
      expect(inRoom.some((p) => p.detail), `${r.code} detail`).toBe(true);
    }
  });

  it('turns every entry into a studio entity, rotations in radians', () => {
    const props = propsFromSetBible();
    expect(props).toHaveLength(house.props.length);
    const sofa = props.find((p) => p.name === 'Kanepe')!;
    expect(sofa.rotationY).toBeCloseTo(Math.PI, 9);
    const lights = practicalsFromSetBible();
    expect(lights).toHaveLength(house.practicals.length);
    for (const l of lights) expect(l.kelvin).toBe(house.lightStandard.kelvin.practical);
  });

  it('builds walls from the Set Bible: open sides and the balcony railing', () => {
    const rooms = roomsFromSetBible();
    const bl = rooms.find((r) => r.code === 'BL')!;
    expect(bl.walls).toEqual({ n: 1.1, s: 0, e: 1.1, w: 1.1 });
    const fs = rooms.find((r) => r.code === 'FS')!;
    expect(Object.values(fs.walls).every((h) => h === house.units.wallHeightM)).toBe(true);
  });
});


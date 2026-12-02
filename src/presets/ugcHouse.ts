// src/presets/ugcHouse.ts
// UGC House preset, generated entirely from the Set Bible (data/ugc-house.json): rooms and wall
// openings, prop placement, practical lamps, camera marks, lenses, heights, shots and the light standard.
import type { AngleLetter, CameraAngle, Room as SetBibleRoom, SetPractical, SetProp, SprintId, UgcHouse } from '../../data/types';
import type { CameraEntity, LightEntity, PropEntity, PropKind, Room, SceneDoc, Shot, ShotSize, Vec3, WallHeights } from '../types';
import { uid } from '../lib/math';
import { abcShots, detailOfRoom, heroOfRoom, subjectPoint, threePoint } from '../lib/auto';
import { ACTIVE_SPRINTS, house } from '../lib/house';
import { distanceForFrame, SHOT_FRAME_HEIGHT } from '../lib/lens';
import { roomCenter } from '../lib/scene';
import { CATEGORY_LAYER, PRESET_MAP } from '../lib/library';
import { DEFAULT_LAYERS } from '../lib/layers';

const H = 2.7;

const room = (
  code: string,
  name: string,
  rect: [number, number, number, number],
  isSet = true,
  walls: Partial<WallHeights> = {},
  height = H,
): Room => ({ id: `room_${code.toLowerCase()}`, code, name, rect, isSet, walls: { n: height, s: height, e: height, w: height, ...walls } });

/** center: [x, z] puts the prop on the floor; [x, y, z] sets the center explicitly. */
const prop = (
  name: string,
  kind: PropKind,
  center: [number, number] | Vec3,
  size: Vec3,
  extra: Partial<PropEntity> = {},
): PropEntity => ({
  id: uid('prop'),
  type: 'prop',
  name,
  kind,
  position: center.length === 3 ? center : [center[0], size[1] / 2, center[1]],
  rotationY: 0,
  size,
  ...extra,
});

/** Library prop. center: [x, z] → resting on floor / ceiling / wall per preset mount; [x, y, z] → explicit center. */
export const lib = (
  presetId: string,
  center: [number, number] | Vec3,
  opts: { name?: string; size?: Vec3; rotationY?: number; hero?: boolean; detail?: boolean } = {},
  wallHeight = H,
): PropEntity => {
  const pr = PRESET_MAP[presetId];
  if (!pr) throw new Error(`Unknown preset ${presetId}`);
  const size: Vec3 = opts.size ?? [...pr.size];
  const y =
    center.length === 3
      ? center[1]
      : pr.mount === 'ceiling'
        ? wallHeight - size[1] / 2 - 0.02
        : (pr.elevation ?? 0) + size[1] / 2;
  const [x, z] = center.length === 3 ? [center[0], center[2]] : center;
  return {
    id: uid('prop'),
    type: 'prop',
    name: opts.name ?? pr.name,
    kind: 'preset',
    preset: presetId,
    position: [x, y, z],
    rotationY: opts.rotationY ?? 0,
    size,
    layer: CATEGORY_LAYER[pr.category],
    hero: opts.hero,
    detail: opts.detail,
  };
};


const practical = (name: string, position: Vec3, roomId: string, intensity = 0.6, kelvin = 2700): LightEntity => ({
  id: uid('light'),
  type: 'light',
  name,
  role: 'practical',
  position,
  target: [position[0], 0, position[2]],
  kelvin,
  intensity,
  roomId,
});

export function emptyScene(name = 'Yeni sahne'): SceneDoc {
  return {
    id: uid('scene'),
    name,
    version: 1,
    rooms: [room('R1', 'Oda 1', [0, 0, 5, 4])],
    props: [prop('Creator', 'person', [2.5, 2], [0.5, 1.7, 0.35], { hero: true, layer: 'genel' })],
    cameras: [],
    lights: [],
    shots: [],
    layers: DEFAULT_LAYERS.map((l) => ({ ...l })),
    settings: { houseKelvin: 4300, practicalKelvin: 2700, wallHeight: H, snap: 0.05 },
    updatedAt: new Date().toISOString(),
  };
}

const roomId = (code: string) => `room_${code.toLowerCase()}`;

/** Set Bible rooms become set rooms; utility zones (corridor, prop storage, technical/WC) non-set rooms. */
export function roomsFromSetBible(data: UgcHouse = house): Room[] {
  const sets = data.rooms.map((r) => room(r.code, r.name, [r.rect.x, r.rect.y, r.rect.w, r.rect.h], true, r.walls ?? {}, data.units.wallHeightM));
  const utility = data.house.utilityZones.map((z) =>
    room(z.code, z.name, [z.rect.x, z.rect.y, z.rect.w, z.rect.h], false, z.walls ?? {}, data.units.wallHeightM),
  );
  return [...sets, ...utility];
}

/** Height (m) for an angle the Set Bible gives no height for; B-camera eye line. */
const DEFAULT_CAMERA_HEIGHT_M = 1.2;
const SHOT_SIZE: Record<AngleLetter, (a: CameraAngle) => ShotSize> = {
  A: () => 'WS',
  B: () => 'MS',
  C: (a) => (a.overhead ? 'OVERHEAD' : 'CU'),
};

/**
 * Cameras + shots for one Set Bible room. Non-overhead cameras stand on their floor mark at the
 * Set Bible height. An overhead camera's mark is where its boom stands; the lens hangs over the
 * room's detail prop, as the auto tool would place it.
 */
export function camerasFromSetBible(doc: SceneDoc, set: SetBibleRoom): { cameras: CameraEntity[]; shots: Shot[] } {
  const target = doc.rooms.find((r) => r.id === roomId(set.code));
  if (!target || set.angles.length !== 3) return { cameras: [], shots: [] };
  const hero = heroOfRoom(doc, target);
  const detail = detailOfRoom(doc, target) ?? hero;
  const subj: Vec3 = hero ? subjectPoint(hero) : roomCenter(target, 0.9);
  const dSubj: Vec3 = detail ? subjectPoint(detail) : subj;

  const cameras = set.angles.map((a): CameraEntity => {
    const lookAt = a.letter === 'C' ? dSubj : subj;
    let position: Vec3;
    if (a.overhead) {
      const lift = distanceForFrame(SHOT_FRAME_HEIGHT.OVERHEAD, a.lensMm35Equiv, '9:16');
      position = [dSubj[0], Math.min(doc.settings.wallHeight - 0.15, dSubj[1] + lift), dSubj[2] + 0.06];
    } else {
      position = [a.floorMark.x, (a.heightCm ?? DEFAULT_CAMERA_HEIGHT_M * 100) / 100, a.floorMark.y];
    }
    return {
      id: uid('cam'),
      type: 'camera',
      name: a.id,
      position,
      target: lookAt,
      focalMm: a.lensMm35Equiv,
      aspect: '9:16',
      roomId: target.id,
      auto: true,
    };
  }) as [CameraEntity, CameraEntity, CameraEntity];

  const camB = cameras[1];
  const distB = Math.hypot(camB.position[0] - subj[0], camB.position[2] - subj[2]);
  const shots = abcShots(target, cameras, Number(Math.min(0.5, distB * 0.35).toFixed(2)), SHOT_SIZE.C(set.angles[2]));
  return { cameras, shots };
}

const toRad = (deg: number) => (deg * Math.PI) / 180;

/** One studio prop from a Set Bible placement: a library preset, or a basic primitive with a size. */
export function propFromSetBible(sp: SetProp, wallHeight = H): PropEntity {
  const center: [number, number] | Vec3 = sp.centerHeightM === undefined ? [sp.x, sp.y] : [sp.x, sp.centerHeightM, sp.y];
  if (sp.preset) {
    const p = lib(sp.preset, center, { name: sp.name, size: sp.size, rotationY: sp.rotationDeg === undefined ? undefined : toRad(sp.rotationDeg), hero: sp.hero, detail: sp.detail }, wallHeight);
    return sp.layer ? { ...p, layer: sp.layer } : p;
  }
  if (!sp.kind || !sp.size) throw new Error(`Set Bible prop "${sp.name ?? sp.room}" needs a preset, or a kind and a size`);
  return prop(sp.name ?? sp.kind, sp.kind, center, sp.size, {
    ...(sp.rotationDeg === undefined ? {} : { rotationY: toRad(sp.rotationDeg) }),
    ...(sp.hero ? { hero: true } : {}),
    ...(sp.detail ? { detail: true } : {}),
    ...(sp.layer ? { layer: sp.layer } : {}),
  });
}

export const propsFromSetBible = (data: UgcHouse = house): PropEntity[] => data.props.map((p) => propFromSetBible(p, data.units.wallHeightM));

export const practicalsFromSetBible = (data: UgcHouse = house): LightEntity[] =>
  data.practicals.map((l: SetPractical) =>
    practical(l.name, [l.x, l.heightM, l.y], roomId(l.room), l.intensity, data.lightStandard.kelvin.practical),
  );

export function createUgcHouse(sprints: readonly SprintId[] = ACTIVE_SPRINTS, data: UgcHouse = house): SceneDoc {
  const rooms = roomsFromSetBible(data);
  const { kelvin } = data.lightStandard;

  const props = propsFromSetBible(data);
  const lights = practicalsFromSetBible(data);

  let doc: SceneDoc = {
    id: 'ugc-house',
    name: 'UGC House',
    version: 1,
    rooms,
    props,
    cameras: [],
    lights,
    shots: [],
    layers: DEFAULT_LAYERS.map((l) => ({ ...l })),
    settings: { houseKelvin: kelvin.key, practicalKelvin: kelvin.practical, wallHeight: data.units.wallHeightM, snap: 0.05 },
    updatedAt: new Date().toISOString(),
  };

  // Timeline order follows the Set Bible room order.
  for (const set of data.rooms.filter((r) => sprints.includes(r.mvpSprint))) {
    const r = camerasFromSetBible(doc, set);
    doc = { ...doc, cameras: [...doc.cameras, ...r.cameras], shots: [...doc.shots, ...r.shots] };
    const b = r.cameras[1];
    if (b) doc = { ...doc, lights: [...doc.lights, ...threePoint(doc, b)] };
  }
  return doc;
}

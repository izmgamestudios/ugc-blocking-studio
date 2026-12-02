// src/presets/ugcHouse.ts
// UGC House preset. Rooms, camera marks, lenses, heights, shots and the light standard are generated
// from the Set Bible (data/ugc-house.json). Only prop placement and wall openings live here, because
// the Set Bible has no prop coordinates or wall data yet.
import type { AngleLetter, CameraAngle, Room as SetBibleRoom, SprintId, UgcHouse } from '../../data/types';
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
): Room => ({ id: `room_${code.toLowerCase()}`, code, name, rect, isSet, walls: { n: H, s: H, e: H, w: H, ...walls } });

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

const PI = Math.PI;

const practical = (name: string, position: Vec3, roomId: string, intensity = 0.6): LightEntity => ({
  id: uid('light'),
  type: 'light',
  name,
  role: 'practical',
  position,
  target: [position[0], 0, position[2]],
  kelvin: 2700,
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

/** Studio-only wall data: sides that are open (0) or low (balcony railing), keyed by Set Bible code. */
const WALL_OVERRIDES: Record<string, Partial<WallHeights>> = {
  BL: { n: 1.1, w: 1.1, e: 1.1, s: 0 },
  SL: { n: 0, e: 0 },
  YM: { n: 0, e: 0, w: 0 },
  MT: { n: 0, w: 0 },
  KR: { n: 0, s: 0, e: 0, w: 0 },
};

const roomId = (code: string) => `room_${code.toLowerCase()}`;

/** Set Bible rooms become set rooms; utility zones (corridor, prop storage, technical/WC) non-set rooms. */
export function roomsFromSetBible(data: UgcHouse = house): Room[] {
  const sets = data.rooms.map((r) => room(r.code, r.name, [r.rect.x, r.rect.y, r.rect.w, r.rect.h], true, WALL_OVERRIDES[r.code]));
  const utility = data.house.utilityZones.map((z) =>
    room(z.code, z.name, [z.rect.x, z.rect.y, z.rect.w, z.rect.h], false, WALL_OVERRIDES[z.code]),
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

export function createUgcHouse(sprints: readonly SprintId[] = ACTIVE_SPRINTS, data: UgcHouse = house): SceneDoc {
  const rooms = roomsFromSetBible(data);
  const { kelvin } = data.lightStandard;

  const props: PropEntity[] = [
    // Salon
    lib('rug', [2.6, 4.8], { size: [3.2, 0.02, 2.4] }),
    lib('sofa-3', [2.64, 5.95], { name: 'Kanepe', size: [2.4, 0.85, 0.95], rotationY: PI }),
    lib('coffee-round', [2.67, 4.6], { name: 'Sehpa Ø80', detail: true }),
    prop('Creator', 'person', [2.64, 5.25], [0.5, 1.7, 0.35], { hero: true, layer: 'genel' }),
    lib('floor-lamp', [4.95, 5.95]),
    lib('olive-tree', [0.6, 2.3]),
    lib('art-frame', [2.6, 1.6, 6.5], { name: 'Soyut baskı', rotationY: PI }),
    // Yemek
    lib('dining-round', [6.82, 4.18], { name: 'Masa Ø120', hero: true, detail: true }),
    lib('chair', [6.82, 3.32], { name: 'Sandalye 1' }),
    lib('chair', [6.82, 5.04], { name: 'Sandalye 2', rotationY: PI }),
    lib('chair', [5.96, 4.18], { name: 'Sandalye 3', rotationY: PI / 2 }),
    lib('chair', [7.68, 4.18], { name: 'Sandalye 4', rotationY: -PI / 2 }),
    lib('pendant', [6.82, 4.18], { name: 'Keten sarkıt' }),
    lib('vase', [6.9, 0.9, 4.1]),
    // Mutfak
    lib('kitchen-run', [11.16, 4.2], { name: 'Tezgah + üst dolap', size: [4.5, 2.3, 0.65], rotationY: -PI / 2 }),
    lib('island', [9.56, 4.45], { name: 'Ada', size: [1.0, 0.92, 2.4], hero: true }),
    lib('cutting-board', [9.5, 0.935, 4.3], { detail: true }),
    prop('Seramik kase', 'cylinder', [9.62, 0.97, 4.75], [0.22, 0.1, 0.22], { layer: 'dekor' }),
    lib('product-bottle', [9.4, 1.045, 4.85], { name: 'Cam şişe' }),
    lib('stool', [8.85, 4.0], { rotationY: PI / 2 }),
    lib('stool', [8.85, 4.9], { rotationY: PI / 2 }),
    lib('fridge', [11.1, 6.2], { rotationY: -PI / 2 }),
    // Balkon
    lib('olive-tree', [0.85, 0.85], { name: 'Zeytin saksı', size: [0.6, 1.6, 0.6] }),
    lib('dining-round', [4.9, 0.85], { name: 'Bistro masa', size: [0.7, 0.74, 0.7], hero: true, detail: true }),
    lib('chair', [4.25, 0.85], { name: 'Hasır sandalye 1', rotationY: PI / 2 }),
    lib('chair', [5.55, 0.85], { name: 'Hasır sandalye 2', rotationY: -PI / 2 }),
    lib('plant', [10.9, 0.85]),
    // Flex Studio
    lib('paper-backdrop', [13.46, 1.15], { name: 'Kağıt fon' }),
    lib('product-table', [13.45, 2.15], { hero: true }),
    lib('product-box', [13.45, 0.895, 2.15], { name: 'Ürün', detail: true }),
    lib('softbox', [12.2, 2.9], { rotationY: PI * 0.8 }),
    lib('softbox', [14.7, 2.9], { rotationY: -PI * 0.8 }),
    // Giriş
    prop('Konsol', 'box', [14.85, 5.0], [0.4, 0.8, 1.4], { hero: true, detail: true, layer: 'mobilya' }),
    lib('mirror-round', [15.12, 1.5, 5.0], { name: 'Yuvarlak ayna', rotationY: -PI / 2 }),
    lib('bench', [11.98, 4.9], { name: 'Bank', size: [1.0, 0.45, 0.4], rotationY: PI / 2 }),
    lib('door', [15.2, 4.6], { name: 'Giriş kapısı', rotationY: PI / 2 }),
    // Yatak
    lib('bed-double', [2.18, 9.75], { name: 'Yatak', rotationY: PI, hero: true, detail: true }),
    lib('nightstand', [0.95, 10.6], { name: 'Komodin 1', rotationY: PI }),
    lib('nightstand', [3.4, 10.6], { name: 'Komodin 2', rotationY: PI }),
    lib('table-lamp', [0.95, 0.75, 10.6], { name: 'Abajur 1' }),
    lib('table-lamp', [3.4, 0.75, 10.6], { name: 'Abajur 2' }),
    // Vanity
    lib('vanity-double', [6.45, 8.07], { name: 'Çift lavabo tezgah', size: [2.2, 0.85, 0.55], hero: true, detail: true }),
    lib('mirror-round', [5.9, 1.5, 7.78], { name: 'Ayna 1', size: [0.7, 0.7, 0.04] }),
    lib('mirror-round', [7.0, 1.5, 7.78], { name: 'Ayna 2', size: [0.7, 0.7, 0.04] }),
    // Çalışma
    lib('desk', [9.91, 8.3], { name: 'Meşe masa', hero: true }),
    lib('monitor', [9.91, 1.0, 8.1], { detail: true }),
    lib('office-chair', [9.91, 9.0], { rotationY: PI }),
    lib('bookshelf', [10.0, 10.67], { name: 'Raf duvarı', size: [2.6, 2.0, 0.32], rotationY: PI }),
    // Prop deposu
    lib('bookshelf', [12.3, 9.28], { name: 'Raf sistemi', size: [2.9, 2.0, 0.45], rotationY: PI / 2 }),
  ];

  const lights: LightEntity[] = [
    practical('Zemin lambası (practical)', [4.95, 1.55, 5.95], 'room_sl'),
    practical('Keten sarkıt (practical)', [6.82, 1.85, 4.18], 'room_ym', 0.8),
    practical('Ada sarkıtı (practical)', [9.56, 1.9, 4.45], 'room_mt', 0.5),
    practical('Komodin abajur (practical)', [0.95, 0.75, 10.55], 'room_yt', 0.4),
  ];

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
    settings: { houseKelvin: kelvin.key, practicalKelvin: kelvin.practical, wallHeight: H, snap: 0.05 },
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

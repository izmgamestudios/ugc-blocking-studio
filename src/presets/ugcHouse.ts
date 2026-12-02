// src/presets/ugcHouse.ts
// UGC House sample layout (~165 m² incl. balcony). Mirrors the "UGC House — Set Bible" floor plan.
import type { LightEntity, PropEntity, PropKind, Room, SceneDoc, Vec3, WallHeights } from '../types';
import { uid } from '../lib/math';
import { autoAngles, threePoint } from '../lib/auto';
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

export function createUgcHouse(): SceneDoc {
  const rooms: Room[] = [
    room('BL', 'Balkon', [0, 0, 11.64, 1.75], true, { n: 1.1, w: 1.1, e: 1.1, s: 0 }),
    room('SL', 'Salon', [0, 1.75, 5.45, 4.91], true, { n: 0, e: 0 }),
    room('YM', 'Yemek', [5.45, 1.75, 2.73, 4.91], true, { n: 0, e: 0, w: 0 }),
    room('MT', 'Mutfak', [8.18, 1.75, 3.46, 4.91], true, { n: 0, w: 0 }),
    room('FS', 'Flex Studio', [11.64, 0, 3.63, 3.93]),
    room('GR', 'Giriş', [11.64, 3.93, 3.63, 2.73]),
    room('KR', 'Koridor', [0, 6.66, 15.27, 0.98], false, { n: 0, s: 0, e: 0, w: 0 }),
    room('YT', 'Yatak', [0, 7.64, 4.91, 3.27]),
    room('VN', 'Vanity', [4.91, 7.64, 3.09, 3.27]),
    room('CL', 'Çalışma', [8, 7.64, 4, 3.27]),
    room('PR', 'Prop deposu', [12, 7.64, 1.82, 3.27], false),
    room('TK', 'Teknik / WC', [13.82, 7.64, 1.45, 3.27], false),
  ];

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
    settings: { houseKelvin: 4300, practicalKelvin: 2700, wallHeight: H, snap: 0.05 },
    updatedAt: new Date().toISOString(),
  };

  for (const id of ['room_sl', 'room_mt', 'room_fs']) {
    const r = autoAngles(doc, id);
    doc = { ...doc, cameras: [...doc.cameras, ...r.cameras], shots: [...doc.shots, ...r.shots] };
    const b = r.cameras[1];
    if (b) doc = { ...doc, lights: [...doc.lights, ...threePoint(doc, b)] };
  }
  return doc;
}

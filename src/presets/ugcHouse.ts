// src/presets/ugcHouse.ts
// UGC House sample layout (~165 m² incl. balcony). Mirrors the "UGC House — Set Bible" floor plan.
import type { LightEntity, PropEntity, PropKind, Room, SceneDoc, Vec3, WallHeights } from '../types';
import { uid } from '../lib/math';
import { autoAngles, threePoint } from '../lib/auto';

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
    props: [prop('Creator', 'person', [2.5, 2], [0.5, 1.7, 0.35], { hero: true })],
    cameras: [],
    lights: [],
    shots: [],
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
    prop('Halı', 'box', [2.6, 4.8], [3.2, 0.02, 2.4]),
    prop('Kanepe', 'box', [2.64, 5.95], [2.4, 0.85, 0.95]),
    prop('Sehpa Ø80', 'cylinder', [2.67, 4.6], [0.8, 0.42, 0.8], { detail: true }),
    prop('Creator', 'person', [2.64, 5.25], [0.5, 1.7, 0.35], { hero: true }),
    prop('Zemin lambası', 'cylinder', [4.95, 5.95], [0.35, 1.6, 0.35]),
    prop('Zeytin ağacı', 'cylinder', [0.6, 2.3], [0.6, 1.8, 0.6]),
    // Yemek
    prop('Masa Ø120', 'cylinder', [6.82, 4.18], [1.2, 0.75, 1.2], { hero: true, detail: true }),
    prop('Sandalye 1', 'box', [6.82, 3.32], [0.45, 0.9, 0.45]),
    prop('Sandalye 2', 'box', [6.82, 5.04], [0.45, 0.9, 0.45]),
    prop('Sandalye 3', 'box', [5.96, 4.18], [0.45, 0.9, 0.45]),
    prop('Sandalye 4', 'box', [7.68, 4.18], [0.45, 0.9, 0.45]),
    prop('Keten sarkıt', 'cylinder', [6.82, 1.95, 4.18], [0.45, 0.3, 0.45]),
    // Mutfak
    prop('Tezgah (arka)', 'box', [11.16, 4.2], [0.65, 0.92, 4.5]),
    prop('Ada', 'box', [9.56, 4.45], [1.0, 0.92, 2.4], { hero: true }),
    prop('Kesme tahtası', 'box', [9.5, 0.935, 4.3], [0.45, 0.03, 0.3], { detail: true }),
    prop('Seramik kase', 'cylinder', [9.62, 0.97, 4.75], [0.22, 0.1, 0.22]),
    prop('Cam şişe', 'cylinder', [9.4, 1.04, 4.85], [0.08, 0.25, 0.08]),
    // Balkon
    prop('Zeytin saksı', 'cylinder', [0.85, 0.85], [0.6, 1.6, 0.6]),
    prop('Bistro masa', 'cylinder', [4.9, 0.85], [0.7, 0.74, 0.7], { hero: true, detail: true }),
    prop('Hasır sandalye 1', 'box', [4.25, 0.85], [0.45, 0.85, 0.45]),
    prop('Hasır sandalye 2', 'box', [5.55, 0.85], [0.45, 0.85, 0.45]),
    // Flex Studio
    prop('Kağıt fon', 'box', [13.46, 1.3, 0.4], [2.7, 2.6, 0.05]),
    prop('Fon zemin', 'box', [13.46, 1.15], [2.7, 0.01, 1.5]),
    prop('Ürün masası', 'cylinder', [13.45, 2.15], [0.8, 0.75, 0.8], { hero: true }),
    prop('Ürün', 'box', [13.45, 0.875, 2.15], [0.15, 0.25, 0.15], { detail: true }),
    // Giriş
    prop('Konsol', 'box', [14.85, 5.0], [0.4, 0.8, 1.4], { hero: true, detail: true }),
    prop('Yuvarlak ayna', 'box', [15.1, 1.5, 5.0], [0.04, 0.8, 0.8]),
    prop('Bank', 'box', [11.98, 4.9], [0.4, 0.45, 1.0]),
    // Yatak
    prop('Yatak', 'box', [2.18, 9.85], [1.8, 0.55, 2.0], { hero: true, detail: true }),
    prop('Başlık', 'box', [2.18, 10.75], [1.9, 1.1, 0.08]),
    prop('Komodin 1', 'box', [0.95, 10.55], [0.45, 0.5, 0.4]),
    prop('Komodin 2', 'box', [3.4, 10.55], [0.45, 0.5, 0.4]),
    // Vanity
    prop('Çift lavabo tezgah', 'box', [6.45, 8.05], [2.2, 0.85, 0.55], { hero: true, detail: true }),
    prop('Ayna 1', 'box', [5.9, 1.5, 7.76], [0.6, 0.7, 0.03]),
    prop('Ayna 2', 'box', [7.0, 1.5, 7.76], [0.6, 0.7, 0.03]),
    // Çalışma
    prop('Meşe masa', 'box', [9.91, 8.3], [1.6, 0.75, 0.75], { hero: true }),
    prop('Monitör', 'box', [9.91, 1.0, 8.05], [0.6, 0.4, 0.05], { detail: true }),
    prop('Sandalye', 'box', [9.91, 9.0], [0.55, 1.0, 0.55]),
    prop('Raf duvarı', 'box', [10.0, 10.65], [2.6, 2.0, 0.3]),
    // Prop deposu
    prop('Raf sistemi', 'box', [12.35, 9.28], [0.45, 2.0, 2.9]),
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

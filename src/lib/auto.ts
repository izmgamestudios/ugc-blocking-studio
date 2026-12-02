// src/lib/auto.ts
// Semi-automatic tools: they propose cameras / lights / framing that the user then refines by hand.
import type { CameraEntity, LightEntity, PropEntity, Room, SceneDoc, Shot, ShotSize, Vec3 } from '../types';
import { add, flatDist, norm, rotY, scale, sub, toRad, uid } from './math';
import { distanceForFrame, SHOT_FRAME_HEIGHT } from './lens';
import { clampToRoom, inRoom, roomAt, roomCenter } from './scene';

const propsIn = (doc: SceneDoc, room: Room): PropEntity[] =>
  doc.props.filter((p) => p.kind !== 'wall' && inRoom(room, p.position));

const footprint = (p: PropEntity): number => p.size[0] * p.size[2];

export function heroOfRoom(doc: SceneDoc, room: Room): PropEntity | undefined {
  const inside = propsIn(doc, room);
  return inside.find((p) => p.hero) ?? [...inside].filter((p) => p.size[1] > 0.1).sort((a, b) => footprint(b) - footprint(a))[0];
}

export function detailOfRoom(doc: SceneDoc, room: Room): PropEntity | undefined {
  const inside = propsIn(doc, room);
  return (
    inside.find((p) => p.detail) ??
    inside.find((p) => p.hero && p.kind !== 'person') ??
    [...inside].filter((p) => p.kind !== 'person' && p.size[1] > 0.1).sort((a, b) => footprint(b) - footprint(a))[0]
  );
}

/** Look-at point of a prop: eye-line for people, top surface for objects. */
export function subjectPoint(p: PropEntity): Vec3 {
  const top = p.position[1] + p.size[1] / 2;
  return [p.position[0], Math.max(0.3, p.kind === 'person' ? top - 0.15 : top), p.position[2]];
}

/** True if the (x,z) point sits inside a prop footprint taller than 0.5 m (camera can't stand there). */
function blocked(doc: SceneDoc, p: Vec3, pad = 0.15): boolean {
  return doc.props.some((o) => {
    if (o.size[1] < 0.5 && o.kind !== 'wall') return false;
    const r = Math.max(o.size[0], o.size[2]) / 2 + pad;
    return Math.abs(p[0] - o.position[0]) < r && Math.abs(p[2] - o.position[2]) < r;
  });
}

/**
 * Standard A/B/C coverage shots for a room: A establishing (static), B creator/product (dolly-in),
 * C detail. Shared by the auto tool and the Set Bible preset so both read the same on the timeline.
 */
export function abcShots(
  room: Room,
  [camA, camB, camC]: [CameraEntity, CameraEntity, CameraEntity],
  dollyAmountB: number,
  sizeC: ShotSize,
): Shot[] {
  return [
    {
      id: uid('shot'),
      cameraId: camA.id,
      title: `${room.name} — establishing`,
      size: 'WS',
      move: 'static',
      amount: 0,
      duration: 3,
      notes: 'Mekânı tanıt; ürün kadrajda küçük ama okunur.',
    },
    {
      id: uid('shot'),
      cameraId: camB.id,
      title: `${room.name} — creator / ürün anlatımı`,
      size: 'MS',
      move: 'dolly-in',
      amount: dollyAmountB,
      duration: 5,
      notes: 'Hook ilk 2 sn. Göz hizası, 1/3 kuralı.',
    },
    {
      id: uid('shot'),
      cameraId: camC.id,
      title: `${room.name} — detay / eller`,
      size: sizeC,
      move: 'static',
      amount: 0,
      duration: 3,
      notes: 'Ürün etiketi ve doku net; arka plan sade.',
    },
  ];
}

/** Auto A/B/C coverage for a room: A wide establishing, B medium on hero, C overhead detail. */
export function autoAngles(doc: SceneDoc, roomId: string): { cameras: CameraEntity[]; shots: Shot[] } {
  const room = doc.rooms.find((r) => r.id === roomId);
  if (!room) return { cameras: [], shots: [] };
  const hero = heroOfRoom(doc, room);
  const detail = detailOfRoom(doc, room) ?? hero;
  const subj: Vec3 = hero ? subjectPoint(hero) : roomCenter(room, 0.9);
  const aspect = '9:16' as const;
  const [x, z, w, d] = room.rect;
  const ins = Math.min(0.35, w / 4, d / 4);
  const corners: Vec3[] = [
    [x + ins, 1.5, z + ins],
    [x + w - ins, 1.5, z + ins],
    [x + ins, 1.5, z + d - ins],
    [x + w - ins, 1.5, z + d - ins],
  ];
  const free = corners.filter((c) => !blocked(doc, c));
  const pool = free.length ? free : corners;
  const posA = pool.reduce((best, c) => (flatDist(c, subj) > flatDist(best, subj) ? c : best));

  const dirFlat = norm([posA[0] - subj[0], 0, posA[2] - subj[2]]);
  const dB = distanceForFrame(SHOT_FRAME_HEIGHT.MS, 35, aspect);
  const posB = clampToRoom(room, [subj[0] + dirFlat[0] * dB, 1.2, subj[2] + dirFlat[2] * dB], 0.25);

  const dSubj: Vec3 = detail ? subjectPoint(detail) : subj;
  const dC = distanceForFrame(SHOT_FRAME_HEIGHT.OVERHEAD, 50, aspect);
  const posC: Vec3 = [dSubj[0], Math.min(doc.settings.wallHeight - 0.15, dSubj[1] + dC), dSubj[2] + 0.06];

  const mk = (suffix: string, position: Vec3, target: Vec3, focalMm: number): CameraEntity => ({
    id: uid('cam'),
    type: 'camera',
    name: `${room.code}-${suffix}`,
    position,
    target,
    focalMm,
    aspect,
    roomId: room.id,
    auto: true,
  });
  const camA = mk('A', posA, subj, 24);
  const camB = mk('B', posB, subj, 35);
  const camC = mk('C', posC, dSubj, 50);

  const shots = abcShots(room, [camA, camB, camC], Number(Math.min(0.5, dB * 0.35).toFixed(2)), 'OVERHEAD');
  return { cameras: [camA, camB, camC], shots };
}

/** Classic 3-point rig around a camera's subject, clamped inside the room. */
export function threePoint(doc: SceneDoc, cam: CameraEntity): LightEntity[] {
  const subj = cam.target;
  const room = roomAt(doc, subj);
  const maxY = doc.settings.wallHeight - 0.1;
  const toCam = norm([cam.position[0] - subj[0], 0, cam.position[2] - subj[2]]);
  const at = (deg: number, dist: number, h: number): Vec3 => {
    const v = rotY(add(subj, scale(toCam, dist)), subj, toRad(deg));
    const p: Vec3 = [v[0], Math.min(maxY, h), v[2]];
    return room ? clampToRoom(room, p, 0.2) : p;
  };
  const k = doc.settings.houseKelvin;
  const base = { type: 'light' as const, target: subj, kelvin: k, roomId: room?.id, rigFor: cam.id };
  return [
    { ...base, id: uid('light'), name: `${cam.name} Key`, role: 'key', position: at(45, 2, Math.max(1.7, subj[1] + 0.6)), intensity: 1 },
    { ...base, id: uid('light'), name: `${cam.name} Fill`, role: 'fill', position: at(-40, 2.4, subj[1] + 0.3), intensity: 0.35 },
    { ...base, id: uid('light'), name: `${cam.name} Back`, role: 'back', position: at(165, 1.6, subj[1] + 0.9), intensity: 0.6 },
  ];
}

/** Re-aim a camera at the hero of the room it stands in. */
export function aimAtHero(doc: SceneDoc, cam: CameraEntity): Vec3 | undefined {
  const room = roomAt(doc, cam.position);
  if (!room) return undefined;
  const hero = heroOfRoom(doc, room);
  return hero ? subjectPoint(hero) : roomCenter(room, 0.9);
}

/** Move a camera along its view axis so the subject fills the given shot size. */
export function frameForSize(doc: SceneDoc, cam: CameraEntity, size: ShotSize): Pick<CameraEntity, 'position'> {
  const dist = Math.max(0.3, distanceForFrame(SHOT_FRAME_HEIGHT[size], cam.focalMm, cam.aspect));
  const t = cam.target;
  if (size === 'OVERHEAD') {
    return { position: [t[0], Math.min(doc.settings.wallHeight - 0.15, t[1] + dist), t[2] + 0.06] };
  }
  let dir = norm(sub(cam.position, t));
  if (Math.abs(dir[1]) > 0.95) dir = [0, 0.2, 1];
  const p = add(t, scale(dir, dist));
  const room = roomAt(doc, t);
  const clamped = room ? clampToRoom(room, p, 0.2) : p;
  return { position: [clamped[0], Math.max(0.2, Math.min(doc.settings.wallHeight - 0.1, clamped[1])), clamped[2]] };
}

/** Lock every light to the house standard: practicals warm, everything else house Kelvin. */
export function applyHouseStandard(doc: SceneDoc): LightEntity[] {
  return doc.lights.map((l) => ({
    ...l,
    kelvin: l.role === 'practical' ? doc.settings.practicalKelvin : doc.settings.houseKelvin,
  }));
}

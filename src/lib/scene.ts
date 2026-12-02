// src/lib/scene.ts
import type { Entity, Room, SceneDoc, Vec3 } from '../types';
import { isMotionLog } from '../motion/log';

export function findEntity(doc: SceneDoc, id: string | null): Entity | undefined {
  if (!id) return undefined;
  return (
    doc.props.find((e) => e.id === id) ?? doc.cameras.find((e) => e.id === id) ?? doc.lights.find((e) => e.id === id)
  );
}

export const roomCenter = (r: Room, y = 0): Vec3 => [r.rect[0] + r.rect[2] / 2, y, r.rect[1] + r.rect[3] / 2];

export function inRoom(r: Room, p: Vec3, pad = 0): boolean {
  const [x, z, w, d] = r.rect;
  return p[0] >= x - pad && p[0] <= x + w + pad && p[2] >= z - pad && p[2] <= z + d + pad;
}

/** Smallest room containing p (set rooms preferred). */
export function roomAt(doc: SceneDoc, p: Vec3): Room | undefined {
  const hits = doc.rooms.filter((r) => inRoom(r, p));
  hits.sort((a, b) => Number(b.isSet) - Number(a.isSet) || a.rect[2] * a.rect[3] - b.rect[2] * b.rect[3]);
  return hits[0];
}

export function clampToRoom(r: Room, p: Vec3, inset = 0.3): Vec3 {
  const [x, z, w, d] = r.rect;
  const ix = Math.min(inset, w / 2 - 0.01);
  const iz = Math.min(inset, d / 2 - 0.01);
  return [Math.min(x + w - ix, Math.max(x + ix, p[0])), p[1], Math.min(z + d - iz, Math.max(z + iz, p[2]))];
}

export function sceneBounds(doc: SceneDoc): [number, number, number, number] {
  if (!doc.rooms.length) return [-1, -1, 12, 10];
  let minX = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxZ = -Infinity;
  for (const r of doc.rooms) {
    minX = Math.min(minX, r.rect[0]);
    minZ = Math.min(minZ, r.rect[1]);
    maxX = Math.max(maxX, r.rect[0] + r.rect[2]);
    maxZ = Math.max(maxZ, r.rect[1] + r.rect[3]);
  }
  return [minX, minZ, maxX - minX, maxZ - minZ];
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isVec3 = (v: unknown): v is Vec3 => Array.isArray(v) && v.length === 3 && v.every(isNum);

/** Structural validation for imported / loaded scene JSON. */
export function isSceneDoc(x: unknown): x is SceneDoc {
  if (!x || typeof x !== 'object') return false;
  const d = x as Record<string, unknown>;
  if (d.version !== 1 || typeof d.id !== 'string' || typeof d.name !== 'string') return false;
  for (const k of ['rooms', 'props', 'cameras', 'lights', 'shots']) if (!Array.isArray(d[k])) return false;
  const s = d.settings as Record<string, unknown> | undefined;
  if (!s || !isNum(s.houseKelvin) || !isNum(s.practicalKelvin) || !isNum(s.wallHeight) || !isNum(s.snap)) return false;
  const okPos = (arr: unknown[]) => arr.every((e) => !!e && typeof e === 'object' && isVec3((e as { position?: unknown }).position));
  if (d.motionLogs !== undefined && !(Array.isArray(d.motionLogs) && d.motionLogs.every(isMotionLog))) return false;
  return okPos(d.props as unknown[]) && okPos(d.cameras as unknown[]) && okPos(d.lights as unknown[]);
}

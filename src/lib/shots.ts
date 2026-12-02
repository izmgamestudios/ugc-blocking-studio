// src/lib/shots.ts
// Shot evaluation (preset move or keyframes) and non-destructive timeline edits: split, trim, merge.
import type { CameraEntity, CamKey, Shot, Vec3 } from '../types';
import { evalMove } from './moves';
import { uid } from './math';

export interface ShotPose {
  position: Vec3;
  target: Vec3;
  focalMm: number;
  rollDeg: number;
}

/** The step part of a generated title ("Hook → Demo → CTA · Demo — creator anlatır" → "Demo — creator anlatır"). */
export const shortTitle = (title: string): string => {
  const i = title.lastIndexOf(' · ');
  return (i >= 0 ? title.slice(i + 3) : title).trim();
};

export const shotRange = (s: Shot): [number, number] => s.range ?? [0, 1];
export const hasKeys = (s: Shot): boolean => !!s.keyframes && s.keyframes.length > 0;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Uniform Catmull-Rom between p1 and p2. */
function catmull(p0: Vec3, p1: Vec3, p2: Vec3, p3: Vec3, t: number): Vec3 {
  const t2 = t * t;
  const t3 = t2 * t;
  const f = (a: number, b: number, c: number, d: number) =>
    0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
  return [f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1]), f(p0[2], p1[2], p2[2], p3[2])];
}

export const sortKeys = (keys: CamKey[]): CamKey[] => [...keys].sort((a, b) => a.t - b.t);

export function evalKeys(keysIn: CamKey[], t: number): ShotPose {
  const keys = sortKeys(keysIn);
  const first = keys[0];
  const last = keys[keys.length - 1];
  const roll = (k: CamKey) => k.rollDeg ?? 0;
  if (t <= first.t || keys.length === 1) return { position: first.position, target: first.target, focalMm: first.focalMm, rollDeg: roll(first) };
  if (t >= last.t) return { position: last.position, target: last.target, focalMm: last.focalMm, rollDeg: roll(last) };
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1].t) i++;
  const k1 = keys[i];
  const k2 = keys[i + 1];
  const k0 = keys[i - 1] ?? k1;
  const k3 = keys[i + 2] ?? k2;
  const u = (t - k1.t) / Math.max(1e-6, k2.t - k1.t);
  return {
    position: catmull(k0.position, k1.position, k2.position, k3.position, u),
    target: catmull(k0.target, k1.target, k2.target, k3.target, u),
    focalMm: lerp(k1.focalMm, k2.focalMm, u * u * (3 - 2 * u)),
    rollDeg: lerp(roll(k1), roll(k2), u * u * (3 - 2 * u)),
  };
}

/** Pose of a shot at `local` seconds from its start. */
export function evalShot(shot: Shot, cam: CameraEntity, local: number): ShotPose {
  if (shot.keyframes && shot.keyframes.length) return evalKeys(shot.keyframes, local);
  const [a, b] = shotRange(shot);
  const u = shot.duration > 0 ? Math.min(1, Math.max(0, local / shot.duration)) : 0;
  const pose = evalMove({ position: cam.position, target: cam.target }, shot.move, shot.amount, a + (b - a) * u);
  return { ...pose, focalMm: cam.focalMm, rollDeg: cam.rollDeg ?? 0 };
}

export const totalDuration = (shots: Shot[]): number => shots.reduce((n, s) => n + s.duration, 0);

export function shotStart(shots: Shot[], id: string): number {
  let t = 0;
  for (const s of shots) {
    if (s.id === id) return t;
    t += s.duration;
  }
  return 0;
}

export function shotAt(shots: Shot[], time: number): { shot: Shot; index: number; local: number; start: number } | null {
  let t = 0;
  for (let i = 0; i < shots.length; i++) {
    const s = shots[i];
    if (time < t + s.duration || i === shots.length - 1) return { shot: s, index: i, start: t, local: Math.max(0, Math.min(s.duration, time - t)) };
    t += s.duration;
  }
  return null;
}

/** Sample a shot as keyframes (used to bake preset moves before merging / keyframing). */
export function bakeKeys(shot: Shot, cam: CameraEntity, samples = shot.move.startsWith('pan') || shot.move.startsWith('orbit') ? 5 : 3): CamKey[] {
  if (shot.keyframes && shot.keyframes.length) return sortKeys(shot.keyframes).map((k) => ({ ...k }));
  if (shot.move === 'static') {
    const p = evalShot(shot, cam, 0);
    return [{ t: 0, ...p }];
  }
  const out: CamKey[] = [];
  for (let i = 0; i < samples; i++) {
    const t = (shot.duration * i) / (samples - 1);
    out.push({ t, ...evalShot(shot, cam, t) });
  }
  return out;
}

const round = (v: number) => Math.round(v * 1000) / 1000;

export function splitShot(shot: Shot, at: number): [Shot, Shot] | null {
  if (at <= 0.1 || at >= shot.duration - 0.1) return null;
  if (shot.keyframes && shot.keyframes.length) {
    const keys = sortKeys(shot.keyframes);
    const mid = { t: at, ...evalKeys(keys, at) };
    const k1 = [...keys.filter((k) => k.t < at), mid];
    const k2 = [{ ...mid, t: 0 }, ...keys.filter((k) => k.t > at).map((k) => ({ ...k, t: round(k.t - at) }))];
    return [
      { ...shot, duration: round(at), keyframes: k1 },
      { ...shot, id: uid('shot'), title: `${shot.title} (2)`, duration: round(shot.duration - at), keyframes: k2 },
    ];
  }
  const [a, b] = shotRange(shot);
  const m = a + ((b - a) * at) / shot.duration;
  return [
    { ...shot, duration: round(at), range: [a, m] },
    { ...shot, id: uid('shot'), title: `${shot.title} (2)`, duration: round(shot.duration - at), range: [m, b] },
  ];
}

/** Trim (or extend) a clip from one side. Preset moves keep their speed; extending past the move's end slows nothing — it holds. */
export function trimShot(orig: Shot, side: 'start' | 'end', newDuration: number): Shot {
  const d = Math.max(0.3, Math.round(newDuration * 10) / 10);
  const delta = d - orig.duration; // >0 extend, <0 cut
  if (orig.keyframes && orig.keyframes.length) {
    const keys = sortKeys(orig.keyframes);
    if (side === 'end') {
      const kept = keys.filter((k) => k.t < d);
      if (delta < 0) kept.push({ t: d, ...evalKeys(keys, d) });
      return { ...orig, duration: d, keyframes: kept.length ? kept : [{ t: 0, ...evalKeys(keys, 0) }] };
    }
    const shift = -delta; // seconds removed from the head (negative = added)
    const moved = keys.map((k) => ({ ...k, t: round(k.t - shift) })).filter((k) => k.t > 0);
    const head = { t: 0, ...evalKeys(keys, Math.max(0, shift)) };
    return { ...orig, duration: d, keyframes: [head, ...moved] };
  }
  const [a, b] = shotRange(orig);
  const rate = (b - a) / Math.max(0.001, orig.duration); // range units per second
  if (side === 'end') {
    const nb = Math.min(1, Math.max(a, b + rate * delta));
    return { ...orig, duration: d, range: [a, nb] };
  }
  const na = Math.max(0, Math.min(b, a - rate * delta));
  return { ...orig, duration: d, range: [na, b] };
}

/** Merge two adjacent clips of the same camera into one continuous shot. */
export function mergeShots(s1: Shot, s2: Shot, cam: CameraEntity): Shot | null {
  if (s1.cameraId !== s2.cameraId) return null;
  const r1 = shotRange(s1);
  const r2 = shotRange(s2);
  const sameMove = !hasKeys(s1) && !hasKeys(s2) && s1.move === s2.move && s1.amount === s2.amount;
  if (sameMove && Math.abs(r1[1] - r2[0]) < 1e-3) {
    return { ...s1, duration: round(s1.duration + s2.duration), range: [r1[0], r2[1]], notes: [s1.notes, s2.notes].filter(Boolean).join(' / ') };
  }
  const k1 = bakeKeys(s1, cam);
  const k2 = bakeKeys(s2, cam).map((k) => ({ ...k, t: round(k.t + s1.duration) }));
  return {
    ...s1,
    duration: round(s1.duration + s2.duration),
    move: 'static',
    amount: 0,
    range: undefined,
    keyframes: [...k1, ...k2],
    notes: [s1.notes, s2.notes].filter(Boolean).join(' / '),
  };
}

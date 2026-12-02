// src/motion/log.ts
// Motion logs: validation, duration, and baking a log into timeline keyframes.
import type { CamKey, MotionLog, MotionSample } from '../types';

/** 10 minutes at 30 Hz; longer recordings are cut here. */
export const MAX_SAMPLES = 18_000;

export const logDuration = (l: Pick<MotionLog, 'samples'>): number => (l.samples.length ? l.samples[l.samples.length - 1].t : 0);

/**
 * Keyframes every `interval` seconds (plus the last sample), so a 30 Hz log becomes a light
 * Catmull-Rom path the timeline can edit. t is rebased to start at 0.
 */
export function bakeLog(log: Pick<MotionLog, 'samples' | 'focalMm'>, interval = 0.2): CamKey[] {
  const s = log.samples;
  if (!s.length) return [];
  const t0 = s[0].t;
  const keys: CamKey[] = [];
  let next = t0;
  for (let i = 0; i < s.length; i++) {
    const last = i === s.length - 1;
    if (s[i].t + 1e-9 >= next || last) {
      keys.push({ t: Math.round((s[i].t - t0) * 1000) / 1000, position: [...s[i].position], target: [...s[i].target], focalMm: log.focalMm, rollDeg: s[i].rollDeg });
      next = s[i].t + interval;
    }
  }
  return keys;
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isVec = (v: unknown, n: number): boolean => Array.isArray(v) && v.length === n && v.every(isNum);

function isSample(x: unknown): x is MotionSample {
  if (!x || typeof x !== 'object') return false;
  const s = x as Record<string, unknown>;
  return isNum(s.t) && isVec(s.q, 4) && (s.p === undefined || isVec(s.p, 3)) && isVec(s.position, 3) && isVec(s.target, 3) && isNum(s.rollDeg);
}

/** Structural check for logs read from files. */
export function isMotionLog(x: unknown): x is MotionLog {
  if (!x || typeof x !== 'object') return false;
  const l = x as Record<string, unknown>;
  return (
    typeof l.id === 'string' &&
    typeof l.name === 'string' &&
    typeof l.cameraId === 'string' &&
    (l.source === 'earth' || l.source === 'xr') &&
    typeof l.device === 'string' &&
    typeof l.recordedAt === 'string' &&
    isNum(l.focalMm) &&
    Array.isArray(l.samples) &&
    l.samples.length <= MAX_SAMPLES &&
    l.samples.every(isSample)
  );
}

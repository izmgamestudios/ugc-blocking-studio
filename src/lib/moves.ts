// src/lib/moves.ts
import type { CameraMove, Vec3 } from '../types';
import { add, norm, rotY, scale, sub, toRad } from './math';

export interface CamPose {
  position: Vec3;
  target: Vec3;
  /** Roll in degrees; positive = clockwise as the operator sees it. */
  rollDeg?: number;
}

/** Applies a pose's roll to a three.js camera after lookAt (cameras look down their local -Z). */
export const cameraRollRad = (rollDeg = 0): number => -(rollDeg * Math.PI) / 180;

export const CAMERA_MOVES: CameraMove[] = [
  'static',
  'dolly-in',
  'dolly-out',
  'truck-left',
  'truck-right',
  'pan-left',
  'pan-right',
  'orbit-left',
  'orbit-right',
  'crane-up',
  'crane-down',
];

export const MOVE_DEFAULT_AMOUNT: Record<CameraMove, number> = {
  static: 0,
  'dolly-in': 0.6,
  'dolly-out': 0.6,
  'truck-left': 0.8,
  'truck-right': 0.8,
  'pan-left': 25,
  'pan-right': 25,
  'orbit-left': 30,
  'orbit-right': 30,
  'crane-up': 0.6,
  'crane-down': 0.6,
};

export const moveUnit = (m: CameraMove): string =>
  m === 'static' ? '' : m.startsWith('pan') || m.startsWith('orbit') ? '°' : 'm';

const ease = (t: number): number => t * t * (3 - 2 * t);

/** Camera pose at normalized time t ∈ [0, 1] of a move. */
export function evalMove(p: CamPose, move: CameraMove, amount: number, t: number): CamPose {
  const k = ease(Math.min(1, Math.max(0, t)));
  if (move === 'static' || k === 0) return p;
  const dir = norm(sub(p.target, p.position));
  const flat = norm([dir[0], 0, dir[2]]);
  const right: Vec3 = [-flat[2], 0, flat[0]];
  const angle = toRad(amount) * k;

  switch (move) {
    case 'dolly-in':
      return { position: add(p.position, scale(dir, amount * k)), target: p.target };
    case 'dolly-out':
      return { position: add(p.position, scale(dir, -amount * k)), target: p.target };
    case 'truck-left': {
      const d = scale(right, -amount * k);
      return { position: add(p.position, d), target: add(p.target, d) };
    }
    case 'truck-right': {
      const d = scale(right, amount * k);
      return { position: add(p.position, d), target: add(p.target, d) };
    }
    case 'pan-left':
      return { position: p.position, target: rotY(p.target, p.position, angle) };
    case 'pan-right':
      return { position: p.position, target: rotY(p.target, p.position, -angle) };
    case 'orbit-left':
      return { position: rotY(p.position, p.target, -angle), target: p.target };
    case 'orbit-right':
      return { position: rotY(p.position, p.target, angle), target: p.target };
    case 'crane-up':
      return { position: add(p.position, [0, amount * k, 0]), target: p.target };
    case 'crane-down':
      return { position: add(p.position, [0, -amount * k, 0]), target: p.target };
    default:
      return p;
  }
}

/** Sampled camera positions along a move (for plan path preview). */
export function samplePath(p: CamPose, move: CameraMove, amount: number, steps = 16): Vec3[] {
  const out: Vec3[] = [];
  for (let i = 0; i <= steps; i++) out.push(evalMove(p, move, amount, i / steps).position);
  return out;
}

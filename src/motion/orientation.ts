// src/motion/orientation.ts
// Phone pose → scene camera. Pure math, no DOM.
//
// Sources:
//  - 'earth': DeviceOrientation (gyro, every phone): alpha/beta/gamma → quaternion in the earth frame
//    (X east, Y north, Z up). Rotation only.
//  - 'xr': WebXR 'local' space (ARCore on Android Chrome): quaternion + position in metres, y up, -z ahead.
//
// Scene frame: y up, ground on x/z, "ahead" = -z. Earth → scene: (X, Y, Z) → (X, Z, -Y).
// A calibration maps the phone pose at that moment onto the bound camera's pose; afterwards the camera
// follows the phone's change in yaw / pitch / roll (and position for 'xr').
import type { Vec3 } from '../types';

export type Quat = [number, number, number, number]; // x, y, z, w
export type PoseSource = 'earth' | 'xr';

const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;

/** W3C DeviceOrientation (Z-X'-Y'' intrinsic) → quaternion, compensated for screen rotation. */
export function quatFromDeviceOrientation(alpha: number, beta: number, gamma: number, screenAngleDeg = 0): Quat {
  const x = beta * D2R;
  const y = gamma * D2R;
  const z = alpha * D2R;
  const cX = Math.cos(x / 2);
  const cY = Math.cos(y / 2);
  const cZ = Math.cos(z / 2);
  const sX = Math.sin(x / 2);
  const sY = Math.sin(y / 2);
  const sZ = Math.sin(z / 2);
  const q: Quat = [
    sX * cY * cZ - cX * sY * sZ,
    cX * sY * cZ + sX * cY * sZ,
    cX * cY * sZ + sX * sY * cZ,
    cX * cY * cZ - sX * sY * sZ,
  ];
  if (!screenAngleDeg) return q;
  // Landscape: the screen (and the user's notion of "up") is rotated around the device z axis.
  const h = (-screenAngleDeg * D2R) / 2;
  return quatMul(q, [0, 0, Math.sin(h), Math.cos(h)]);
}

export function quatMul(a: Quat, b: Quat): Quat {
  const [ax, ay, az, aw] = a;
  const [bx, by, bz, bw] = b;
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ];
}

export function rotateVec(q: Quat, v: Vec3): Vec3 {
  const [x, y, z, w] = q;
  // t = 2 * cross(q.xyz, v); v' = v + w t + cross(q.xyz, t)
  const tx = 2 * (y * v[2] - z * v[1]);
  const ty = 2 * (z * v[0] - x * v[2]);
  const tz = 2 * (x * v[1] - y * v[0]);
  return [v[0] + w * tx + (y * tz - z * ty), v[1] + w * ty + (z * tx - x * tz), v[2] + w * tz + (x * ty - y * tx)];
}

const earthToScene = (v: Vec3): Vec3 => [v[0], v[2], -v[1]];

/** Back-camera forward and up vectors in the scene frame. */
export function cameraBasis(q: Quat, src: PoseSource): { forward: Vec3; up: Vec3 } {
  const f = rotateVec(q, [0, 0, -1]);
  const u = rotateVec(q, [0, 1, 0]);
  return src === 'earth' ? { forward: earthToScene(f), up: earthToScene(u) } : { forward: f, up: u };
}

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
const norm = (a: Vec3): Vec3 => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

export interface Ypr {
  /** Radians, 0 = looking -z, positive toward +x. */
  yaw: number;
  /** Radians, positive = looking up. */
  pitch: number;
  /** Radians, positive = clockwise as the operator sees it (matches CameraEntity.rollDeg). */
  roll: number;
}

/** Yaw / pitch / roll of a camera basis. Looking straight up/down, yaw comes from the up vector. */
export function yprFromBasis(forward: Vec3, up: Vec3): Ypr {
  const f = norm(forward);
  const pitch = Math.asin(Math.max(-1, Math.min(1, f[1])));
  const horizontal = Math.hypot(f[0], f[2]);
  if (horizontal < 1e-3) {
    // Bird's-eye / worm's-eye: the top of the frame says where "ahead" is.
    const ahead = f[1] < 0 ? up : ([-up[0], -up[1], -up[2]] as Vec3);
    return { yaw: Math.atan2(ahead[0], -ahead[2]), pitch, roll: 0 };
  }
  const yaw = Math.atan2(f[0], -f[2]);
  const right0 = norm(cross(f, [0, 1, 0]));
  const up0 = cross(right0, f);
  const roll = Math.atan2(dot(up, right0), dot(up, up0));
  return { yaw, pitch, roll };
}

export const wrapPi = (a: number): number => {
  let r = (a + Math.PI) % (2 * Math.PI);
  if (r < 0) r += 2 * Math.PI;
  return r - Math.PI;
};

/** Rotate a ground-plane offset by `a` radians in the yaw convention above. */
export function rotateYaw(v: Vec3, a: number): Vec3 {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [v[0] * c - v[2] * s, v[1], v[0] * s + v[2] * c];
}

export interface CameraRest {
  position: Vec3;
  target: Vec3;
  rollDeg: number;
}

export interface Calibration {
  phone: Ypr;
  /** Phone position at calibration ('xr' only). */
  phonePos?: Vec3;
  camera: CameraRest;
  camYaw: number;
  camPitch: number;
  distance: number;
}

export function calibrate(phone: Ypr, camera: CameraRest, phonePos?: Vec3): Calibration {
  const d: Vec3 = [camera.target[0] - camera.position[0], camera.target[1] - camera.position[1], camera.target[2] - camera.position[2]];
  const distance = Math.max(0.2, len(d));
  const f = norm(d);
  return {
    phone,
    phonePos,
    camera,
    camYaw: Math.atan2(f[0], -f[2]),
    camPitch: Math.asin(Math.max(-1, Math.min(1, f[1]))),
    distance,
  };
}

const MAX_PITCH = 89 * D2R;

/**
 * Camera pose for the current phone pose. Rotation follows the phone's change since calibration;
 * with 'xr' the position follows too (metres × `scale`), turned so "phone forward" = "camera forward".
 */
export function applyPhonePose(cal: Calibration, phone: Ypr, phonePos?: Vec3, scale = 1): CameraRest {
  const yaw = cal.camYaw + wrapPi(phone.yaw - cal.phone.yaw);
  const pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, cal.camPitch + (phone.pitch - cal.phone.pitch)));
  const rollDeg = cal.camera.rollDeg + wrapPi(phone.roll - cal.phone.roll) * R2D;
  let position = cal.camera.position;
  if (phonePos && cal.phonePos) {
    const delta: Vec3 = [(phonePos[0] - cal.phonePos[0]) * scale, (phonePos[1] - cal.phonePos[1]) * scale, (phonePos[2] - cal.phonePos[2]) * scale];
    const turned = rotateYaw(delta, cal.camYaw - cal.phone.yaw);
    position = [position[0] + turned[0], position[1] + turned[1], position[2] + turned[2]];
  }
  const dir: Vec3 = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
  const target: Vec3 = [position[0] + dir[0] * cal.distance, position[1] + dir[1] * cal.distance, position[2] + dir[2] * cal.distance];
  return { position, target, rollDeg: Math.round(rollDeg * 10) / 10 };
}

/** Pose message → yaw/pitch/roll in the scene frame. */
export const phoneYpr = (q: Quat, src: PoseSource): Ypr => {
  const { forward, up } = cameraBasis(q, src);
  return yprFromBasis(forward, up);
};

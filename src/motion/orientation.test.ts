// src/motion/orientation.test.ts
import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../types';
import { applyPhonePose, calibrate, cameraBasis, phoneYpr, quatFromDeviceOrientation, rotateYaw, wrapPi, yprFromBasis, type Quat } from './orientation';

const close = (a: Vec3, b: Vec3, d = 4) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], d));
const DEG = Math.PI / 180;

describe('device orientation → scene basis', () => {
  it('flat on a table, face up: the back camera looks down', () => {
    const { forward } = cameraBasis(quatFromDeviceOrientation(0, 0, 0), 'earth');
    close(forward, [0, -1, 0]);
  });

  it('held upright facing north: the back camera looks ahead (-z), top of phone is up', () => {
    const { forward, up } = cameraBasis(quatFromDeviceOrientation(0, 90, 0), 'earth');
    close(forward, [0, 0, -1]);
    close(up, [0, 1, 0]);
  });

  it('turning to the right (compass alpha decreases) increases yaw', () => {
    const a = phoneYpr(quatFromDeviceOrientation(0, 90, 0), 'earth');
    const b = phoneYpr(quatFromDeviceOrientation(-30, 90, 0), 'earth');
    expect(wrapPi(b.yaw - a.yaw)).toBeCloseTo(30 * DEG, 3);
  });

  it('tilting the top of the phone back raises pitch', () => {
    const p = phoneYpr(quatFromDeviceOrientation(0, 110, 0), 'earth');
    expect(p.pitch).toBeCloseTo(20 * DEG, 3);
  });

  it('measures roll clockwise as the operator sees it', () => {
    const ypr = yprFromBasis([0, 0, -1], [Math.sin(15 * DEG), Math.cos(15 * DEG), 0]);
    expect(ypr.roll).toBeCloseTo(15 * DEG, 6);
  });

  it('gives an XR quaternion the same frame as the scene', () => {
    const half = (45 * DEG) / 2;
    const yawLeft: Quat = [0, Math.sin(half), 0, Math.cos(half)]; // +45° about y = turn left
    expect(phoneYpr(yawLeft, 'xr').yaw).toBeCloseTo(-45 * DEG, 4);
  });
});

describe('phone → camera mapping', () => {
  const camera = { position: [2, 1.5, 4] as Vec3, target: [2, 1.5, 1] as Vec3, rollDeg: 0 };
  const rest = phoneYpr(quatFromDeviceOrientation(10, 90, 0), 'earth');
  const cal = calibrate(rest, camera);

  it('leaves the camera untouched at the calibration pose', () => {
    const out = applyPhonePose(cal, rest);
    close(out.position, camera.position);
    close(out.target, camera.target);
    expect(out.rollDeg).toBeCloseTo(0, 1);
  });

  it('pans the camera by the phone turn, keeping the aim distance', () => {
    const turned = phoneYpr(quatFromDeviceOrientation(10 - 90, 90, 0), 'earth');
    const out = applyPhonePose(cal, turned);
    close(out.target, [5, 1.5, 4], 3);
  });

  it('clamps pitch short of straight up', () => {
    const up = applyPhonePose(cal, { ...rest, pitch: rest.pitch + Math.PI });
    expect(up.target[1] - up.position[1]).toBeLessThan(3);
  });

  it('moves with an XR phone, turned into the camera heading', () => {
    const xr = calibrate({ yaw: Math.PI / 2, pitch: 0, roll: 0 }, camera, [0, 0, 0]);
    // Phone faces +x; walking 1 m forward along its own heading = camera dolly 1 m along -z.
    const out = applyPhonePose(xr, { yaw: Math.PI / 2, pitch: 0, roll: 0 }, [1, 0, 0]);
    close(out.position, [2, 1.5, 3], 6);
  });

  it('rotateYaw turns -z toward +x for positive angles', () => {
    close(rotateYaw([0, 0, -1], Math.PI / 2), [1, 0, 0], 9);
  });
});

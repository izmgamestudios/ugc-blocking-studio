// src/motion/tracking.test.ts
import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from '../store';
import { createUgcHouse } from '../presets/ugcHouse';
import { quatFromDeviceOrientation } from './orientation';
import { isPoseMsg, trackedPoses, useTracking, type PoseMsg } from './tracking';

const pose = (alpha: number, t: number): PoseMsg => ({ type: 'pose', t, q: quatFromDeviceOrientation(alpha, 90, 0), src: 'earth' });

describe('phone tracking store', () => {
  beforeEach(() => {
    useStore.getState().setScene(createUgcHouse());
    for (const id of Object.keys(useTracking.getState().tracks)) useTracking.getState().stop(id);
  });

  it('calibrates on the first pose, then turns the camera with the phone', () => {
    const cam = useStore.getState().scene.cameras[0];
    const tr = useTracking.getState();
    tr.start('phone-1', 'iPhone', cam.id, 'earth');
    tr.pose('phone-1', pose(0, 1));
    const first = trackedPoses(useTracking.getState().tracks).get(cam.id)!;
    first.target.forEach((v, i) => expect(v).toBeCloseTo(cam.target[i], 6));
    tr.pose('phone-1', pose(-90, 1.1));
    const turned = trackedPoses(useTracking.getState().tracks).get(cam.id)!;
    expect(Math.hypot(turned.target[0] - cam.target[0], turned.target[2] - cam.target[2])).toBeGreaterThan(0.5);
    // The scene document itself is untouched while tracking.
    expect(useStore.getState().scene.cameras[0].target).toEqual(cam.target);
  });

  it('records a motion log into the scene and bakes it into a shot', () => {
    const cam = useStore.getState().scene.cameras[1];
    const tr = useTracking.getState();
    tr.start('phone-2', 'Android', cam.id, 'earth');
    tr.setRecording('phone-2', true);
    for (let i = 0; i <= 30; i++) tr.pose('phone-2', pose(-i, 10 + i / 30));
    tr.setRecording('phone-2', false);
    const logs = useStore.getState().scene.motionLogs ?? [];
    expect(logs).toHaveLength(1);
    expect(logs[0].cameraId).toBe(cam.id);
    expect(logs[0].samples).toHaveLength(31);
    expect(logs[0].samples[0].t).toBe(0);
    expect(logs[0].samples[30].t).toBeCloseTo(1, 3);
    const before = useStore.getState().scene.shots.length;
    useStore.getState().shotFromLog(logs[0].id);
    const shots = useStore.getState().scene.shots;
    expect(shots).toHaveLength(before + 1);
    expect(shots[shots.length - 1].keyframes!.length).toBeGreaterThanOrEqual(6);
    expect(shots[shots.length - 1].cameraId).toBe(cam.id);
  });

  it('commits the tracked pose to the camera as one undo step', () => {
    const cam = useStore.getState().scene.cameras[2];
    const tr = useTracking.getState();
    tr.start('phone-3', 'iPhone', cam.id, 'earth');
    tr.pose('phone-3', pose(0, 1));
    tr.pose('phone-3', pose(-45, 2));
    tr.commit('phone-3');
    const moved = useStore.getState().scene.cameras.find((c) => c.id === cam.id)!;
    expect(moved.target).not.toEqual(cam.target);
    useStore.getState().undo();
    expect(useStore.getState().scene.cameras.find((c) => c.id === cam.id)!.target).toEqual(cam.target);
  });

  it('ignores malformed or mismatched pose messages', () => {
    expect(isPoseMsg({ type: 'pose', t: 1, q: [0, 0, 0], src: 'earth' })).toBe(false);
    expect(isPoseMsg({ type: 'pose', t: 1, q: [0, 0, 0, Number.NaN], src: 'earth' })).toBe(false);
    expect(isPoseMsg({ type: 'pose', t: 1, q: [0, 0, 0, 1], src: 'gps' })).toBe(false);
    const cam = useStore.getState().scene.cameras[0];
    useTracking.getState().start('phone-4', 'iPhone', cam.id, 'xr');
    useTracking.getState().pose('phone-4', pose(0, 1)); // earth pose on an xr track
    expect(useTracking.getState().tracks['phone-4'].count).toBe(0);
  });
});

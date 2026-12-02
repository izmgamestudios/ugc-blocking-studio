// src/lib/cmrtdz.test.ts
import { describe, expect, it } from 'vitest';
import { createUgcHouse } from '../presets/ugcHouse';
import type { MotionLog } from '../types';
import { bakeLog, isMotionLog, logDuration } from '../motion/log';
import { decodeCmrtdz, encodeCmrtdz, makeCmrtdz } from './cmrtdz';

const log = (n = 31): MotionLog => ({
  id: 'mlog-1',
  name: 'MT-B · iPhone',
  cameraId: 'cam-1',
  source: 'earth',
  device: 'iPhone',
  recordedAt: '2026-12-02T10:00:00.000Z',
  focalMm: 35,
  samples: Array.from({ length: n }, (_, i) => ({
    t: i / 30,
    q: [0, 0, 0, 1] as [number, number, number, number],
    position: [1, 1.5, i * 0.01] as [number, number, number],
    target: [1, 1.5, -2] as [number, number, number],
    rollDeg: i * 0.1,
  })),
});

describe('.cmrtdz', () => {
  it('round-trips a scene with motion logs through gzip', async () => {
    const scene = { ...createUgcHouse(), motionLogs: [log()] };
    const blob = await encodeCmrtdz(makeCmrtdz(scene, scene.motionLogs, new Date('2026-12-02T00:00:00Z')));
    const head = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
    expect([head[0], head[1]]).toEqual([0x1f, 0x8b]);
    expect(blob.size).toBeLessThan(JSON.stringify(scene).length / 3);
    const back = await decodeCmrtdz(blob);
    expect(back.scene?.name).toBe(scene.name);
    expect(back.scene?.cameras).toHaveLength(scene.cameras.length);
    expect(back.motionLogs[0].samples).toHaveLength(31);
    expect(back.exportedAt).toBe('2026-12-02T00:00:00.000Z');
  });

  it('accepts logs-only files and plain JSON', async () => {
    const plain = new Blob([JSON.stringify(makeCmrtdz(undefined, [log(3)]))]);
    const back = await decodeCmrtdz(plain);
    expect(back.scene).toBeUndefined();
    expect(back.motionLogs).toHaveLength(1);
  });

  it('rejects other files, newer versions and corrupt logs', async () => {
    await expect(decodeCmrtdz(new Blob(['{"hello":1}']))).rejects.toThrow('cmrtdz dosyası değil');
    await expect(decodeCmrtdz(new Blob([JSON.stringify({ ...makeCmrtdz(undefined, []), version: 99 })]))).rejects.toThrow('sürüm');
    const bad = { ...log(2), samples: [{ t: 0, q: [0, 0, 0] }] };
    await expect(decodeCmrtdz(new Blob([JSON.stringify(makeCmrtdz(undefined, [bad as unknown as MotionLog]))]))).rejects.toThrow('hareket logu');
    await expect(decodeCmrtdz(new Blob(['not json']))).rejects.toThrow('JSON');
  });

  it('stops inflating a decompression bomb', async () => {
    const zeros = new Blob([new Uint8Array(1024 * 1024)]);
    const parts: Blob[] = [];
    for (let i = 0; i < 210; i++) parts.push(zeros);
    const gz = await new Response(new Blob(parts).stream().pipeThrough(new CompressionStream('gzip'))).blob();
    await expect(decodeCmrtdz(gz)).rejects.toThrow('200 MB');
  });
});

describe('motion log baking', () => {
  it('keeps a keyframe every 0.2 s plus the last sample, rebased to t = 0', () => {
    const l = log(31); // 0 … 1.0 s at 30 Hz
    const keys = bakeLog(l);
    expect(keys[0].t).toBe(0);
    expect(keys[keys.length - 1].t).toBeCloseTo(1, 3);
    expect(keys.length).toBeGreaterThanOrEqual(6);
    expect(keys.length).toBeLessThanOrEqual(7);
    expect(keys.every((k) => k.focalMm === 35)).toBe(true);
    expect(logDuration(l)).toBeCloseTo(1, 6);
  });

  it('validates log structure', () => {
    expect(isMotionLog(log(2))).toBe(true);
    expect(isMotionLog({ ...log(2), source: 'gps' })).toBe(false);
  });
});

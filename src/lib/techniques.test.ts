// src/lib/techniques.test.ts
import { describe, expect, it } from 'vitest';
import { createUgcHouse } from '../presets/ugcHouse';
import type { Vec3 } from '../types';
import { inRoom } from './scene';
import { CHAPTERS, SOURCE, TECHNIQUES, TECHNIQUE_MAP, type RecipeCtx } from './techniques';
import { buildTemplate, TEMPLATES, techniqueShot } from './templates';

const ctx: RecipeCtx = { position: [2, 1.5, 4], target: [4, 0.9, 4], focalMm: 35, aspect: '9:16', maxY: 2.55 };
const finite = (v: Vec3) => v.every(Number.isFinite);
const flat = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[2] - b[2]);

describe('technique catalogue', () => {
  it('has unique ids, a known chapter and a page inside the book', () => {
    const ids = TECHNIQUES.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const t of TECHNIQUES) {
      expect(CHAPTERS, t.id).toContain(t.chapter);
      expect(t.page, t.id).toBeGreaterThanOrEqual(11);
      expect(t.page, t.id).toBeLessThanOrEqual(158);
      expect(t.summary.length, t.id).toBeGreaterThan(20);
      expect(t.ugc.length, t.id).toBeGreaterThan(20);
    }
  });

  it('cites the Turkish edition with its ISBN', () => {
    expect(SOURCE.citation).toContain('Vineyard');
    expect(SOURCE.citation).toContain('978-605-61751-2-1');
  });

  it('every recipe yields finite, time-ordered keyframes under the ceiling', () => {
    for (const t of TECHNIQUES.filter((x) => x.recipe)) {
      const r = t.recipe!(ctx);
      expect(r.duration, t.id).toBeGreaterThan(0);
      expect(r.keyframes.length, t.id).toBeGreaterThan(0);
      expect(r.keyframes[0].t, t.id).toBe(0);
      for (let i = 0; i < r.keyframes.length; i++) {
        const k = r.keyframes[i];
        expect(finite(k.position) && finite(k.target), t.id).toBe(true);
        expect(k.position[1], t.id).toBeLessThanOrEqual(ctx.maxY + 1e-9);
        expect(k.position[1], t.id).toBeGreaterThanOrEqual(0.2 - 1e-9);
        if (i) expect(k.t, t.id).toBeGreaterThan(r.keyframes[i - 1].t);
      }
    }
  });

  it('vertigo keeps the subject size: focal length scales with distance', () => {
    const r = TECHNIQUE_MAP.vertigo.recipe!(ctx);
    const [a, b] = [r.keyframes[0], r.keyframes[r.keyframes.length - 1]];
    const ratioA = a.focalMm / flat(a.position, a.target);
    const ratioB = b.focalMm / flat(b.position, b.target);
    expect(flat(b.position, b.target)).toBeLessThan(flat(a.position, a.target));
    expect(ratioB / ratioA).toBeCloseTo(1, 1);
  });

  it('crash zoom only changes focal length, fast', () => {
    const r = TECHNIQUE_MAP['crash-zoom'].recipe!(ctx);
    expect(r.keyframes[1].focalMm).toBeGreaterThan(r.keyframes[0].focalMm * 3);
    expect(r.keyframes[1].t).toBeLessThan(0.5);
    expect(r.keyframes[1].position).toEqual(r.keyframes[0].position);
  });

  it('front-to-top ends directly above the subject', () => {
    const r = TECHNIQUE_MAP['front-to-top'].recipe!(ctx);
    const end = r.keyframes[r.keyframes.length - 1];
    expect(flat(end.position, end.target)).toBeLessThan(0.1);
    expect(end.position[1]).toBeGreaterThan(end.target[1] + 0.5);
  });
});

describe('templates on the UGC House preset', () => {
  const doc = createUgcHouse();
  const mt = doc.rooms.find((r) => r.code === 'MT')!;

  it('builds one keyframed shot per step, citing the source, inside the room', () => {
    for (const tpl of TEMPLATES) {
      const { camera, shots } = buildTemplate(doc, tpl, mt);
      expect(camera.name).toBe(`MT-${tpl.code}`);
      expect(shots, tpl.id).toHaveLength(tpl.steps.length);
      for (const s of shots) {
        expect(s.cameraId).toBe(camera.id);
        expect(s.notes).toContain('Vineyard');
        for (const k of s.keyframes ?? []) expect(inRoom(mt, k.position, 0.001), `${tpl.id} ${s.title}`).toBe(true);
      }
    }
  });

  it('honours step durations by rescaling keyframe times', () => {
    const tpl = TEMPLATES.find((t) => t.id === 'cut-in')!;
    const { shots } = buildTemplate(doc, tpl, mt);
    for (const s of shots) {
      expect(s.duration).toBe(2);
      const last = s.keyframes![s.keyframes!.length - 1];
      expect(last.t).toBeLessThanOrEqual(2);
    }
  });

  it('returns null for reference-only techniques', () => {
    expect(techniqueShot(TECHNIQUE_MAP['rack-focus'], doc.cameras[0], doc)).toBeNull();
  });
});

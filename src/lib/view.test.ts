// src/lib/view.test.ts
import { describe, expect, it } from 'vitest';
import { createUgcHouse } from '../presets/ugcHouse';
import { posedCameras } from './view';
import { evalShot, shortTitle, shotStart } from './shots';

describe('posedCameras (2D/3D follow the timeline)', () => {
  const doc = createUgcHouse();
  const shot = doc.shots[1]; // SL-B dolly-in
  const cam = doc.cameras.find((c) => c.id === shot.cameraId)!;
  const t0 = shotStart(doc.shots, shot.id);

  it('moves the camera of the shot under the playhead along its move', () => {
    const a = posedCameras(doc, t0 + 0.01, true).find((c) => c.id === cam.id)!;
    const b = posedCameras(doc, t0 + shot.duration - 0.01, true).find((c) => c.id === cam.id)!;
    expect(a.position).not.toEqual(b.position);
    const expected = evalShot(shot, cam, shot.duration - 0.01);
    expect(b.position[0]).toBeCloseTo(expected.position[0], 6);
    expect(b.position[2]).toBeCloseTo(expected.position[2], 6);
  });

  it('leaves every other camera and the scene untouched', () => {
    const posed = posedCameras(doc, t0 + 1, true);
    for (const c of posed.filter((x) => x.id !== cam.id)) expect(c).toBe(doc.cameras.find((x) => x.id === c.id));
    expect(doc.cameras.find((c) => c.id === cam.id)!.position).toEqual(cam.position);
  });

  it('returns the raw cameras in Kamera follow mode', () => {
    expect(posedCameras(doc, t0 + 1, false)).toBe(doc.cameras);
  });
});

describe('shortTitle', () => {
  it('keeps the step part of template titles', () => {
    expect(shortTitle('Hook → Demo → CTA · Demo — creator anlatır')).toBe('Demo — creator anlatır');
    expect(shortTitle('Salon — establishing')).toBe('Salon — establishing');
  });
});

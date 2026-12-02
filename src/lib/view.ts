// src/lib/view.ts
// What the camera preview shows right now: the active shot at the playhead, or a raw camera.
import type { CameraEntity, SceneDoc, Shot } from '../types';
import { evalShot, shotStart, type ShotPose } from './shots';

export type FollowMode = 'shot' | 'camera';

export interface ViewState {
  cam: CameraEntity;
  shot?: Shot;
  local: number;
  pose: ShotPose;
}

export function currentView(
  scene: SceneDoc,
  activeShotId: string | null,
  selectedId: string | null,
  playhead: number,
  follow: FollowMode,
): ViewState | null {
  const active = scene.shots.find((s) => s.id === activeShotId);
  const sel = scene.cameras.find((c) => c.id === selectedId);
  if (active && follow === 'shot' && (!sel || sel.id === active.cameraId)) {
    const cam = scene.cameras.find((c) => c.id === active.cameraId);
    if (cam) {
      const local = Math.max(0, Math.min(active.duration, playhead - shotStart(scene.shots, active.id)));
      return { cam, shot: active, local, pose: evalShot(active, cam, local) };
    }
  }
  const cam = sel ?? (active && scene.cameras.find((c) => c.id === active.cameraId)) ?? scene.cameras[0];
  if (!cam) return null;
  return { cam, local: 0, pose: { position: cam.position, target: cam.target, focalMm: cam.focalMm, rollDeg: cam.rollDeg ?? 0 } };
}

// src/lib/view.ts
// What the camera preview shows right now: the active shot at the playhead, or a raw camera.
import type { CameraEntity, SceneDoc, Shot } from '../types';
import { evalShot, shotAt, shotStart, type ShotPose } from './shots';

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

/**
 * Cameras as the 2D plan and 3D gizmos should draw them at `playhead`: the camera of the shot under
 * the playhead takes that shot's evaluated pose (keyframes or preset move); every other camera, and
 * every camera when `enabled` is false (Kamera follow mode while editing), keeps its own transform.
 */
export function posedCameras(scene: SceneDoc, playhead: number, enabled: boolean): CameraEntity[] {
  if (!enabled || !scene.shots.length) return scene.cameras;
  const hit = shotAt(scene.shots, playhead);
  if (!hit) return scene.cameras;
  return scene.cameras.map((c) => {
    if (c.id !== hit.shot.cameraId) return c;
    const p = evalShot(hit.shot, c, hit.local);
    return { ...c, position: p.position, target: p.target, focalMm: p.focalMm, rollDeg: p.rollDeg };
  });
}

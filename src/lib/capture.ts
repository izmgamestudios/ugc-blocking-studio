// src/lib/capture.ts
// Off-screen frame capture from the camera-view renderer (used by the storyboard export).
import * as THREE from 'three';
import type { Aspect } from '../types';
import type { CamPose } from './moves';
import { aspectRatio, vFovDeg } from './lens';
import { cameraRollRad } from './moves';

type CaptureFn = (pose: CamPose, focalMm: number, aspect: Aspect, width: number, supersample?: number) => HTMLCanvasElement;

export const captureApi: { fn: CaptureFn | null } = { fn: null };

// Render targets hold linear color; convert back to sRGB on read-out.
const LINEAR_TO_SRGB = (() => {
  const lut = new Uint8ClampedArray(256);
  for (let i = 0; i < 256; i++) {
    const c = i / 255;
    const s = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
    lut[i] = Math.round(s * 255);
  }
  return lut;
})();

// Reused across frames (video export renders hundreds of frames at one size).
let cached: { rt: THREE.WebGLRenderTarget; w: number; h: number } | null = null;
function getTarget(w: number, h: number): THREE.WebGLRenderTarget {
  if (cached && cached.w === w && cached.h === h) return cached.rt;
  cached?.rt.dispose();
  cached = { rt: new THREE.WebGLRenderTarget(w, h, { depthBuffer: true }), w, h };
  return cached.rt;
}

export function captureFrame(
  gl: THREE.WebGLRenderer,
  scene: THREE.Scene,
  pose: CamPose,
  focalMm: number,
  aspect: Aspect,
  width: number,
  supersample = 2,
): HTMLCanvasElement {
  const ar = aspectRatio(aspect);
  const W = Math.round(width * supersample);
  const H = Math.round(W / ar);
  const rt = getTarget(W, H);
  const cam = new THREE.PerspectiveCamera(vFovDeg(focalMm, aspect), W / H, 0.03, 200);
  cam.position.set(...pose.position);
  cam.lookAt(new THREE.Vector3(...pose.target));
  cam.rotateZ(cameraRollRad(pose.rollDeg));
  cam.updateMatrixWorld();
  cam.updateProjectionMatrix();

  const prev = gl.getRenderTarget();
  gl.setRenderTarget(rt);
  gl.clear();
  gl.render(scene, cam);
  gl.setRenderTarget(prev);

  const buf = new Uint8Array(W * H * 4);
  gl.readRenderTargetPixels(rt, 0, 0, W, H, buf);

  const full = document.createElement('canvas');
  full.width = W;
  full.height = H;
  const ctx = full.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable');
  const img = ctx.createImageData(W, H);
  const row = W * 4;
  for (let y = 0; y < H; y++) {
    const src = (H - 1 - y) * row;
    const dst = y * row;
    for (let x = 0; x < row; x += 4) {
      img.data[dst + x] = LINEAR_TO_SRGB[buf[src + x]];
      img.data[dst + x + 1] = LINEAR_TO_SRGB[buf[src + x + 1]];
      img.data[dst + x + 2] = LINEAR_TO_SRGB[buf[src + x + 2]];
      img.data[dst + x + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  if (supersample === 1) return full;
  const out = document.createElement('canvas');
  out.width = width;
  out.height = Math.round(width / ar);
  const octx = out.getContext('2d');
  if (!octx) throw new Error('2D canvas unavailable');
  octx.imageSmoothingQuality = 'high';
  octx.drawImage(full, 0, 0, out.width, out.height);
  return out;
}

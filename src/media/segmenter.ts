// src/media/segmenter.ts
// Person segmentation for background removal: MediaPipe Tasks Vision ImageSegmenter (Apache-2.0)
// with the Selfie Segmenter model (Apache-2.0). WASM and model are self-hosted (see vite.config.ts,
// public/models/), loaded lazily the first time a layer turns background removal on.
import type { ImageSegmenter } from '@mediapipe/tasks-vision';

let loading: Promise<ImageSegmenter> | null = null;
let segmenter: ImageSegmenter | null = null;
let lastTs = 0;

const asset = (path: string) => new URL(`${import.meta.env.BASE_URL}${path}`, document.baseURI).href;

export function loadSegmenter(): Promise<ImageSegmenter> {
  if (segmenter) return Promise.resolve(segmenter);
  if (!loading) {
    loading = (async () => {
      const { FilesetResolver, ImageSegmenter } = await import('@mediapipe/tasks-vision');
      const fileset = await FilesetResolver.forVisionTasks(asset('mediapipe'));
      const make = (delegate: 'GPU' | 'CPU') =>
        ImageSegmenter.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: asset('models/selfie_segmenter.tflite'), delegate },
          runningMode: 'VIDEO',
          outputConfidenceMasks: true,
          outputCategoryMask: false,
        });
      try {
        segmenter = await make('GPU');
      } catch {
        segmenter = await make('CPU');
      }
      return segmenter;
    })().catch((err) => {
      loading = null;
      throw err;
    });
  }
  return loading;
}

export const segmenterReady = (): boolean => segmenter !== null;

/**
 * Person confidence (0–1) for one frame, or null while the model is still loading.
 * Timestamps must strictly increase per instance, so they are bumped when frames share a clock tick.
 */
export function segmentFrame(source: HTMLVideoElement | HTMLCanvasElement): { conf: Float32Array; width: number; height: number } | null {
  if (!segmenter) {
    void loadSegmenter();
    return null;
  }
  const ts = Math.max(lastTs + 1, Math.round(performance.now()));
  lastTs = ts;
  let out: { conf: Float32Array; width: number; height: number } | null = null;
  segmenter.segmentForVideo(source, ts, (res) => {
    const m = res.confidenceMasks?.[0];
    if (m) out = { conf: m.getAsFloat32Array().slice(), width: m.width, height: m.height };
  });
  return out;
}

// src/media/compositor.ts
// Draws media layers onto a 2D canvas: placement, chroma key or background removal, shape mask,
// opacity. Work is done at ≤ 720 px wide to keep per-pixel keying cheap.
import type { MediaLayer } from './types';
import { chromaKeyPixels, confidenceToAlpha } from './sync';
import { segmentFrame } from './segmenter';

const MAX_WORK_W = 720;

export interface Scratch {
  work: HTMLCanvasElement;
  mask: HTMLCanvasElement;
  seg: HTMLCanvasElement;
  layer: HTMLCanvasElement;
}

export const makeScratch = (): Scratch => ({
  work: document.createElement('canvas'),
  mask: document.createElement('canvas'),
  seg: document.createElement('canvas'),
  layer: document.createElement('canvas'),
});

type Source = HTMLVideoElement | HTMLImageElement;

const sourceSize = (s: Source): [number, number] =>
  s instanceof HTMLVideoElement ? [s.videoWidth, s.videoHeight] : [s.naturalWidth, s.naturalHeight];

const ctx2d = (c: HTMLCanvasElement) => c.getContext('2d', { willReadFrequently: true })!;

function sized(c: HTMLCanvasElement, w: number, h: number) {
  if (c.width !== w) c.width = w;
  if (c.height !== h) c.height = h;
  return c;
}

/** Source frame with keying applied, at work resolution. Null until the source has a frame. */
function processed(layer: MediaLayer, src: Source, s: Scratch): HTMLCanvasElement | null {
  const [vw, vh] = sourceSize(src);
  if (!vw || !vh) return null;
  const w = Math.min(vw, MAX_WORK_W);
  const h = Math.round((vh * w) / vw);
  const work = sized(s.work, w, h);
  const c = ctx2d(work);
  c.save();
  c.clearRect(0, 0, w, h);
  if (layer.flip) {
    c.translate(w, 0);
    c.scale(-1, 1);
  }
  c.drawImage(src, 0, 0, w, h);
  if (layer.key.mode === 'segment' && src instanceof HTMLVideoElement) {
    const res = segmentFrame(src);
    if (res) {
      const seg = sized(s.seg, res.width, res.height);
      const sc = ctx2d(seg);
      const img = sc.createImageData(res.width, res.height);
      confidenceToAlpha(res.conf, img.data, layer.key.threshold);
      sc.putImageData(img, 0, 0);
      c.globalCompositeOperation = 'destination-in';
      c.drawImage(seg, 0, 0, w, h);
    }
  }
  c.restore();
  if (layer.key.mode === 'chroma') {
    const img = c.getImageData(0, 0, w, h);
    chromaKeyPixels(img.data, layer.key.color, layer.key.similarity, layer.key.smoothness, layer.key.spill);
    c.putImageData(img, 0, 0);
  }
  return work;
}

/** Shape mask at frame size: white where the layer shows. */
function shapeMask(layer: MediaLayer, W: number, H: number, s: Scratch): HTMLCanvasElement {
  const m = sized(s.mask, W, H);
  const c = ctx2d(m);
  const { x, y, w, h, feather, invert, shape } = layer.mask;
  c.save();
  c.clearRect(0, 0, W, H);
  c.fillStyle = '#fff';
  if (invert) c.fillRect(0, 0, W, H);
  c.globalCompositeOperation = invert ? 'destination-out' : 'source-over';
  const blur = Math.round(feather * H);
  if (blur > 0) c.filter = `blur(${blur}px)`;
  c.beginPath();
  if (shape === 'ellipse') c.ellipse((x + w / 2) * W, (y + h / 2) * H, (w / 2) * W, (h / 2) * H, 0, 0, Math.PI * 2);
  else c.rect(x * W, y * H, w * W, h * H);
  c.fill();
  c.restore();
  return m;
}

/** Draw one layer onto `out` (W × H). Returns false when the source has no frame yet. */
export function drawLayer(out: CanvasRenderingContext2D, layer: MediaLayer, src: Source, W: number, H: number, s: Scratch): boolean {
  const frame = processed(layer, src, s);
  if (!frame) return false;
  const dh = layer.scale * H;
  const dw = (dh * frame.width) / frame.height;
  const dx = layer.x * W - dw / 2;
  const dy = layer.y * H - dh / 2;
  out.save();
  out.globalAlpha = Math.max(0, Math.min(1, layer.opacity));
  if (layer.mask.shape === 'none') {
    out.drawImage(frame, dx, dy, dw, dh);
  } else {
    const lc = sized(s.layer, W, H);
    const l = ctx2d(lc);
    l.save();
    l.clearRect(0, 0, W, H);
    l.drawImage(frame, dx, dy, dw, dh);
    l.globalCompositeOperation = 'destination-in';
    l.drawImage(shapeMask(layer, W, H, s), 0, 0);
    l.restore();
    out.drawImage(lc, 0, 0);
  }
  out.restore();
  return true;
}

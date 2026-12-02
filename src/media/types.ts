// src/media/types.ts
// Media layers composited over the camera view: video files, the webcam, and phones joined by QR.

export type MediaKind = 'file' | 'webcam' | 'phone';
export type MaskShape = 'none' | 'rect' | 'ellipse';
export type KeyMode = 'none' | 'chroma' | 'segment';

export interface LayerMask {
  shape: MaskShape;
  /** Mask box in frame-normalized units (0–1), top-left origin. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Soft edge in frame-height fraction (0–0.2). */
  feather: number;
  invert: boolean;
}

export interface LayerKey {
  mode: KeyMode;
  /** Chroma key colour, #rrggbb. */
  color: string;
  /** 0–1: how far from the key colour still counts as background. */
  similarity: number;
  /** 0–1: width of the soft edge above `similarity`. */
  smoothness: number;
  /** 0–1: how much of the key colour to pull out of kept pixels (green spill). */
  spill: number;
  /** Segment mode: 0–1 confidence below which a pixel is background. */
  threshold: number;
}

export interface MediaLayer {
  id: string;
  name: string;
  kind: MediaKind;
  /** Object URL for files (session only; never saved into the scene). */
  url?: string;
  /** Still image file (shown for `duration` seconds) rather than video. */
  image?: boolean;
  /** Live MediaStream id for webcam/phone (resolved through the stream registry). */
  streamId?: string;
  /** Timeline second where the clip starts (files). Live layers are always on. */
  start: number;
  /** Seconds trimmed from the head of the file. */
  trimIn: number;
  /** Playable length after trimIn; set from metadata, adjustable for trimming. */
  duration: number;
  opacity: number;
  /** Placement in frame-normalized units: center x/y and scale of the frame height. */
  x: number;
  y: number;
  scale: number;
  /** Mirror horizontally (selfie cameras). */
  flip: boolean;
  /** Only visible while this scene camera is the one on screen; undefined = every camera. */
  cameraId?: string;
  muted: boolean;
  visible: boolean;
  mask: LayerMask;
  key: LayerKey;
}

export const DEFAULT_MASK: LayerMask = { shape: 'none', x: 0.1, y: 0.1, w: 0.8, h: 0.8, feather: 0.02, invert: false };
export const DEFAULT_KEY: LayerKey = { mode: 'none', color: '#00b140', similarity: 0.32, smoothness: 0.12, spill: 0.5, threshold: 0.5 };

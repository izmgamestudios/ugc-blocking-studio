// src/media/store.ts
// Session-only media layer store. Video data never enters the scene document or localStorage:
// files are object URLs, cameras are live MediaStreams held in a registry outside React state.
import { create } from 'zustand';
import { uid } from '../lib/math';
import { DEFAULT_KEY, DEFAULT_MASK, type MediaKind, type MediaLayer } from './types';

const streams = new Map<string, MediaStream>();
export const getStream = (id?: string): MediaStream | undefined => (id ? streams.get(id) : undefined);

/** Largest video file accepted (browser memory, not a server limit). */
export const MAX_VIDEO_BYTES = 1024 * 1024 * 1024;

interface MediaState {
  layers: MediaLayer[];
  selectedLayerId: string | null;
  /** Composite recording in progress. */
  recording: boolean;
  /** Layer ids whose live stream is being recorded to a clip. */
  clipRecording: string[];

  addFile: (file: File, start: number, cameraId?: string) => MediaLayer | null;
  addStream: (stream: MediaStream, kind: Exclude<MediaKind, 'file'>, name: string, cameraId?: string) => MediaLayer;
  addClip: (blob: Blob, name: string, start: number, duration: number, cameraId?: string) => MediaLayer;
  update: (id: string, patch: Partial<MediaLayer>) => void;
  remove: (id: string) => void;
  move: (id: string, dir: -1 | 1) => void;
  select: (id: string | null) => void;
  setRecording: (v: boolean) => void;
  setClipRecording: (id: string, on: boolean) => void;
}

const base = (kind: MediaKind, name: string): MediaLayer => ({
  id: uid('media'),
  name,
  kind,
  start: 0,
  trimIn: 0,
  duration: 0,
  opacity: 1,
  x: 0.5,
  y: 0.5,
  scale: 1,
  flip: kind === 'webcam',
  muted: kind !== 'file',
  visible: true,
  mask: { ...DEFAULT_MASK },
  key: { ...DEFAULT_KEY },
});

export const useMedia = create<MediaState>((set, get) => ({
  layers: [],
  selectedLayerId: null,
  recording: false,
  clipRecording: [],

  addFile: (file, start, cameraId) => {
    if (!file.type.startsWith('video/') && !file.type.startsWith('image/')) return null;
    if (file.size > MAX_VIDEO_BYTES) return null;
    const image = file.type.startsWith('image/');
    const layer: MediaLayer = { ...base('file', file.name.replace(/\.[^.]+$/, '')), url: URL.createObjectURL(file), image, start, cameraId, duration: image ? 5 : 0 };
    set({ layers: [...get().layers, layer], selectedLayerId: layer.id });
    return layer;
  },

  addStream: (stream, kind, name, cameraId) => {
    const layer: MediaLayer = { ...base(kind, name), streamId: stream.id, cameraId };
    streams.set(stream.id, stream);
    // A phone or webcam that disconnects leaves its layer in place but marked hidden.
    for (const t of stream.getVideoTracks()) t.addEventListener('ended', () => get().update(layer.id, { visible: false }));
    set({ layers: [...get().layers, layer], selectedLayerId: layer.id });
    return layer;
  },

  addClip: (blob, name, start, duration, cameraId) => {
    const layer: MediaLayer = { ...base('file', name), url: URL.createObjectURL(blob), start, duration, cameraId };
    set({ layers: [...get().layers, layer], selectedLayerId: layer.id });
    return layer;
  },

  update: (id, patch) => set({ layers: get().layers.map((l) => (l.id === id ? { ...l, ...patch } : l)) }),

  remove: (id) => {
    const l = get().layers.find((x) => x.id === id);
    if (!l) return;
    if (l.url) URL.revokeObjectURL(l.url);
    const s = getStream(l.streamId);
    if (s && !get().layers.some((x) => x.id !== id && x.streamId === l.streamId)) {
      s.getTracks().forEach((t) => t.stop());
      streams.delete(s.id);
    }
    set({ layers: get().layers.filter((x) => x.id !== id), selectedLayerId: get().selectedLayerId === id ? null : get().selectedLayerId });
  },

  move: (id, dir) => {
    const layers = [...get().layers];
    const i = layers.findIndex((l) => l.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= layers.length) return;
    [layers[i], layers[j]] = [layers[j], layers[i]];
    set({ layers });
  },

  select: (selectedLayerId) => set({ selectedLayerId }),
  setRecording: (recording) => set({ recording }),
  setClipRecording: (id, on) => {
    const cur = get().clipRecording.filter((x) => x !== id);
    set({ clipRecording: on ? [...cur, id] : cur });
  },
}));

/** Opens the default webcam (+ mic, muted in the monitor) and adds it as a live layer. */
export async function addWebcam(cameraId?: string): Promise<MediaLayer> {
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { width: { ideal: 1920 }, height: { ideal: 1080 }, facingMode: 'user' },
    audio: true,
  });
  return useMedia.getState().addStream(stream, 'webcam', 'Webcam', cameraId);
}

// src/media/MediaOverlay.tsx
// Canvas over the camera view that composites media layers in timeline sync, and the composite
// recorder (3D frame + layers + audio → WebM).
import { useEffect, useRef } from 'react';
import { useStore } from '../store';
import { currentView } from '../lib/view';
import { trackedPoses, useTracking } from '../motion/tracking';
import { getStream, useMedia } from './store';
import { drawLayer, makeScratch } from './compositor';
import { isLive, layerTimeAt, needsSeek } from './sync';
import type { MediaLayer } from './types';

type El = HTMLVideoElement | HTMLImageElement;
const elements = new Map<string, El>();

/** The <video>/<img> backing a layer (created on first use, kept off-DOM). */
export function elementFor(l: MediaLayer): El | null {
  let el = elements.get(l.id);
  if (!el) {
    if (l.image && l.url) {
      const img = new Image();
      img.src = l.url;
      el = img;
    } else {
      const v = document.createElement('video');
      v.playsInline = true;
      v.preload = 'auto';
      v.crossOrigin = 'anonymous';
      if (l.url) v.src = l.url;
      const stream = getStream(l.streamId);
      if (stream) {
        v.srcObject = stream;
        void v.play().catch(() => undefined);
      }
      if (!isLive(l)) {
        v.addEventListener('loadedmetadata', () => {
          const cur = useMedia.getState().layers.find((x) => x.id === l.id);
          if (cur && !cur.duration && Number.isFinite(v.duration)) useMedia.getState().update(l.id, { duration: Math.max(0.1, v.duration - cur.trimIn) });
        });
      }
      el = v;
    }
    elements.set(l.id, el);
  }
  if (el instanceof HTMLVideoElement) el.muted = l.muted;
  return el;
}

/** Drop elements of removed layers. */
function prune(layers: MediaLayer[]) {
  for (const [id, el] of elements) {
    if (layers.some((l) => l.id === id)) continue;
    if (el instanceof HTMLVideoElement) {
      el.pause();
      el.removeAttribute('src');
      el.srcObject = null;
    }
    elements.delete(id);
  }
}

/** Layers visible at the playhead for the camera on screen, bottom first. */
export function visibleLayers(layers: MediaLayer[], playhead: number, camId: string | undefined): { layer: MediaLayer; time: number }[] {
  return layers
    .map((layer) => ({ layer, ...layerTimeAt(layer, playhead) }))
    .filter((x) => x.visible && (!x.layer.cameraId || x.layer.cameraId === camId))
    .map(({ layer, time }) => ({ layer, time }));
}

/** Keep every file layer's video on the timeline clock: play/pause/seek. */
function syncVideos(layers: MediaLayer[], playhead: number, playing: boolean, camId: string | undefined) {
  const on = new Map(visibleLayers(layers, playhead, camId).map((x) => [x.layer.id, x.time]));
  for (const l of layers) {
    if (isLive(l) || l.image) continue;
    const v = elementFor(l);
    if (!(v instanceof HTMLVideoElement)) continue;
    const t = on.get(l.id);
    if (t === undefined) {
      if (!v.paused) v.pause();
      continue;
    }
    if (needsSeek(v.currentTime, t, playing) && v.readyState >= 1) v.currentTime = t;
    if (playing && v.paused) void v.play().catch(() => undefined);
    if (!playing && !v.paused) v.pause();
  }
}

export function MediaOverlay() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const hasLayers = useMedia((s) => s.layers.length > 0);

  useEffect(() => {
    const scratch = makeScratch();
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const c = canvas.current;
      if (!c) return;
      const { layers } = useMedia.getState();
      prune(layers);
      const st = useStore.getState();
      const view = currentView(st.scene, st.activeShotId, st.selectedId, st.playhead, st.follow, trackedPoses(useTracking.getState().tracks));
      const camId = view?.cam.id;
      syncVideos(layers, st.playhead, !!st.playing, camId);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const W = Math.round(c.clientWidth * dpr);
      const H = Math.round(c.clientHeight * dpr);
      if (!W || !H) return;
      if (c.width !== W) c.width = W;
      if (c.height !== H) c.height = H;
      const ctx = c.getContext('2d')!;
      ctx.clearRect(0, 0, W, H);
      for (const { layer } of visibleLayers(layers, st.playhead, camId)) {
        const el = elementFor(layer);
        if (el) drawLayer(ctx, layer, el, W, H, scratch);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  return <canvas ref={canvas} className="media-overlay" aria-hidden="true" style={{ display: hasLayers ? 'block' : 'none' }} />;
}

// ---------- composite recording ----------

let recorder: MediaRecorder | null = null;
let recRaf = 0;
let audioCtx: AudioContext | null = null;
const elementSources = new WeakMap<HTMLMediaElement, MediaElementAudioSourceNode>();

/**
 * A recording format this browser can both write and play back. Safari may claim WebM recording
 * but plays MP4 far more reliably, so formats the <video> element can't play are skipped.
 */
export function pickMime(
  canRecord: (m: string) => boolean = (m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m),
  canPlay: (container: string) => boolean = (c) => typeof document !== 'undefined' && document.createElement('video').canPlayType(c) !== '',
): string {
  const order = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4;codecs=avc1,mp4a', 'video/mp4'];
  // Playback is judged on the container (video/webm, video/mp4); recording on the full codec string.
  return order.find((m) => canRecord(m) && canPlay(m.split(';')[0])) ?? order.find(canRecord) ?? '';
}

/** Why recording can't run here, or null. */
export function recordingUnsupported(): string | null {
  if (typeof MediaRecorder === 'undefined') return 'Bu tarayıcı video kaydını desteklemiyor (MediaRecorder yok). Güncel Chrome, Edge ya da Safari 14.3+ kullan.';
  if (typeof HTMLCanvasElement !== 'undefined' && !('captureStream' in HTMLCanvasElement.prototype)) return 'Bu tarayıcı kanvas kaydını desteklemiyor (captureStream yok).';
  return null;
}

/**
 * Records what the camera view shows (3D frame + media overlay) plus the audio of unmuted layers.
 * `frame` is the .camview-frame element holding both canvases. Resolves with the WebM on stop.
 */
export function startCompositeRecording(frame: HTMLElement, height = 1920): Promise<Blob> {
  const gl = frame.querySelector<HTMLCanvasElement>('canvas:not(.media-overlay)');
  const overlay = frame.querySelector<HTMLCanvasElement>('canvas.media-overlay');
  if (!gl) return Promise.reject(new Error('Kamera görünümü bulunamadı.'));
  const unsupported = recordingUnsupported();
  if (unsupported) return Promise.reject(new Error(unsupported));
  const ar = gl.clientWidth / Math.max(1, gl.clientHeight);
  const out = document.createElement('canvas');
  out.height = height;
  out.width = Math.round((height * ar) / 2) * 2;
  const ctx = out.getContext('2d')!;
  const draw = () => {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(gl, 0, 0, out.width, out.height);
    if (overlay && overlay.style.display !== 'none') ctx.drawImage(overlay, 0, 0, out.width, out.height);
    recRaf = requestAnimationFrame(draw);
  };
  draw();

  const stream = out.captureStream(30);
  try {
    audioCtx ??= new AudioContext();
    // iOS starts audio contexts suspended; this runs inside the user's tap, so it may resume.
    if (audioCtx.state === 'suspended') void audioCtx.resume();
    const dest = audioCtx.createMediaStreamDestination();
    let any = false;
    for (const l of useMedia.getState().layers) {
      if (l.muted) continue;
      const live = getStream(l.streamId);
      if (live?.getAudioTracks().length) {
        audioCtx.createMediaStreamSource(live).connect(dest);
        any = true;
      } else {
        const el = elements.get(l.id);
        if (el instanceof HTMLVideoElement && !isLive(l)) {
          let src = elementSources.get(el);
          if (!src) {
            src = audioCtx.createMediaElementSource(el);
            src.connect(audioCtx.destination);
            elementSources.set(el, src);
          }
          src.connect(dest);
          any = true;
        }
      }
    }
    if (any) dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
  } catch {
    /* audio is optional: record picture only */
  }

  const chunks: Blob[] = [];
  const mime = pickMime();
  recorder = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 8_000_000 } : undefined);
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise<Blob>((resolve) => {
    recorder!.onstop = () => {
      cancelAnimationFrame(recRaf);
      stream.getVideoTracks().forEach((t) => t.stop());
      resolve(new Blob(chunks, { type: mime || 'video/webm' }));
    };
  });
  recorder.start(250);
  return done;
}

export function stopCompositeRecording() {
  if (recorder && recorder.state !== 'inactive') recorder.stop();
  recorder = null;
}

// ---------- live stream → clip recording ----------

const clipRecorders = new Map<string, { rec: MediaRecorder; start: number; t0: number }>();

/** Records a live layer's raw stream into a new file layer placed at the timeline second it started. */
export function toggleClipRecording(l: MediaLayer, playhead: number) {
  const running = clipRecorders.get(l.id);
  const media = useMedia.getState();
  if (running) {
    running.rec.stop();
    return;
  }
  const stream = getStream(l.streamId);
  if (!stream) return;
  const unsupported = recordingUnsupported();
  if (unsupported) {
    useStore.getState().notify(unsupported);
    return;
  }
  const mime = pickMime();
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
  const chunks: Blob[] = [];
  const entry = { rec, start: playhead, t0: performance.now() };
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  rec.onstop = () => {
    clipRecorders.delete(l.id);
    media.setClipRecording(l.id, false);
    const secs = (performance.now() - entry.t0) / 1000;
    media.addClip(new Blob(chunks, { type: mime || 'video/webm' }), `${l.name} kaydı`, entry.start, Math.max(0.1, secs), l.cameraId);
  };
  clipRecorders.set(l.id, entry);
  media.setClipRecording(l.id, true);
  rec.start(250);
}

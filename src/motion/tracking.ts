// src/motion/tracking.ts
// Live phone → scene-camera tracking. Poses arrive ~30 Hz over the phone's data channel; the bound
// camera is drawn at the tracked pose (2D, 3D, camera view) without touching the scene document, so
// undo history and autosave stay quiet. Recording collects samples into a MotionLog saved on stop.
import { create } from 'zustand';
import { useStore } from '../store';
import { uid } from '../lib/math';
import type { MotionLog, MotionSample, Vec3 } from '../types';
import { applyPhonePose, calibrate, phoneYpr, type Calibration, type CameraRest, type PoseSource, type Quat } from './orientation';
import { MAX_SAMPLES } from './log';

export interface PoseMsg {
  type: 'pose';
  /** Phone clock, seconds. */
  t: number;
  q: Quat;
  p?: Vec3;
  src: PoseSource;
}

export interface Track {
  peerId: string;
  device: string;
  cameraId: string;
  source: PoseSource;
  cal?: Calibration;
  pose?: CameraRest;
  /** Phone poses received, for the status readout. */
  count: number;
  rec: { t0: number; startedAt: string; samples: MotionSample[] } | null;
}

interface TrackingState {
  tracks: Record<string, Track>;
  start: (peerId: string, device: string, cameraId: string, source: PoseSource) => void;
  stop: (peerId: string) => void;
  pose: (peerId: string, msg: PoseMsg) => void;
  recalibrate: (peerId: string) => void;
  setRecording: (peerId: string, on: boolean) => void;
  /** Writes the tracked pose into the camera entity (one undo step). */
  commit: (peerId: string) => void;
}

const isFiniteArr = (a: unknown, n: number): boolean => Array.isArray(a) && a.length === n && a.every((v) => typeof v === 'number' && Number.isFinite(v));

/** Messages come from another device: accept only well-formed poses. */
export const isPoseMsg = (m: unknown): m is PoseMsg => {
  const x = m as PoseMsg;
  return !!x && x.type === 'pose' && typeof x.t === 'number' && Number.isFinite(x.t) && isFiniteArr(x.q, 4) && (x.p === undefined || isFiniteArr(x.p, 3)) && (x.src === 'earth' || x.src === 'xr');
};

function restOf(cameraId: string): CameraRest | undefined {
  const c = useStore.getState().scene.cameras.find((x) => x.id === cameraId);
  return c && { position: [...c.position], target: [...c.target], rollDeg: c.rollDeg ?? 0 };
}

export const useTracking = create<TrackingState>((set, get) => ({
  tracks: {},

  start: (peerId, device, cameraId, source) => {
    const prev = get().tracks[peerId];
    if (prev?.rec) get().setRecording(peerId, false);
    set({ tracks: { ...get().tracks, [peerId]: { peerId, device, cameraId, source, count: 0, rec: null } } });
  },

  stop: (peerId) => {
    if (get().tracks[peerId]?.rec) get().setRecording(peerId, false);
    const { [peerId]: _gone, ...rest } = get().tracks;
    void _gone;
    set({ tracks: rest });
  },

  pose: (peerId, msg) => {
    const tr = get().tracks[peerId];
    if (!tr || msg.src !== tr.source) return;
    const ypr = phoneYpr(msg.q, msg.src);
    let cal = tr.cal;
    if (!cal) {
      const rest = restOf(tr.cameraId);
      if (!rest) return;
      cal = calibrate(ypr, rest, msg.p);
    }
    const pose = applyPhonePose(cal, ypr, msg.p);
    let rec = tr.rec;
    if (rec && rec.samples.length < MAX_SAMPLES) {
      const t = rec.samples.length ? msg.t - rec.t0 : 0;
      rec = {
        ...rec,
        t0: rec.samples.length ? rec.t0 : msg.t,
        samples: [...rec.samples, { t: Math.round(t * 1000) / 1000, q: msg.q, ...(msg.p ? { p: msg.p } : {}), position: pose.position, target: pose.target, rollDeg: pose.rollDeg }],
      };
    }
    set({ tracks: { ...get().tracks, [peerId]: { ...tr, cal, pose, rec, count: tr.count + 1 } } });
  },

  recalibrate: (peerId) => {
    const tr = get().tracks[peerId];
    if (tr) set({ tracks: { ...get().tracks, [peerId]: { ...tr, cal: undefined } } });
  },

  setRecording: (peerId, on) => {
    const tr = get().tracks[peerId];
    if (!tr) return;
    if (on) {
      if (tr.rec) return;
      set({ tracks: { ...get().tracks, [peerId]: { ...tr, rec: { t0: 0, startedAt: new Date().toISOString(), samples: [] } } } });
      return;
    }
    if (!tr.rec) return;
    const { samples, startedAt } = tr.rec;
    set({ tracks: { ...get().tracks, [peerId]: { ...tr, rec: null } } });
    if (samples.length < 2) return;
    const st = useStore.getState();
    const cam = st.scene.cameras.find((c) => c.id === tr.cameraId);
    const n = (st.scene.motionLogs ?? []).filter((l) => l.cameraId === tr.cameraId).length + 1;
    const log: MotionLog = {
      id: uid('mlog'),
      name: `${cam?.name ?? 'Kamera'} · ${tr.device} #${n}`,
      cameraId: tr.cameraId,
      source: tr.source,
      device: tr.device,
      recordedAt: startedAt,
      focalMm: cam?.focalMm ?? 35,
      samples,
    };
    st.addMotionLog(log);
    st.notify(`Hareket logu kaydedildi: ${log.name} (${samples[samples.length - 1].t.toFixed(1)} sn, ${samples.length} örnek)`);
  },

  commit: (peerId) => {
    const tr = get().tracks[peerId];
    if (!tr?.pose) return;
    const st = useStore.getState();
    st.checkpoint();
    st.updateCamera(tr.cameraId, { position: tr.pose.position, target: tr.pose.target, rollDeg: tr.pose.rollDeg });
    get().recalibrate(peerId);
  },
}));

/** Tracked poses by camera id (first phone wins if two drive one camera). */
export function trackedPoses(tracks: Record<string, Track>): Map<string, CameraRest> {
  const out = new Map<string, CameraRest>();
  for (const t of Object.values(tracks)) if (t.pose && !out.has(t.cameraId)) out.set(t.cameraId, t.pose);
  return out;
}

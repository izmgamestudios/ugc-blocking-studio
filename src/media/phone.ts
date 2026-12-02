// src/media/phone.ts
// Phone cameras joined by QR. WebRTC via PeerJS (MIT): the public PeerJS server only brokers the
// connection (signaling); audio/video flow phone → studio peer-to-peer, encrypted (DTLS-SRTP).
import type { DataConnection, MediaConnection, Peer as PeerType } from 'peerjs';
import { useStore } from '../store';
import { useMedia } from './store';
import { toggleClipRecording } from './MediaOverlay';
import { isPoseMsg, useTracking, type PoseMsg } from '../motion/tracking';
import type { PoseSource } from '../motion/orientation';

/** Messages on the data channel. */
export type PhoneMsg =
  | { type: 'cameras'; cameras: { id: string; name: string }[] }
  | { type: 'record'; on: boolean }
  | { type: 'recording'; on: boolean }
  | { type: 'hello'; name: string }
  /** Phone starts/stops driving a scene camera with its gyroscope ('earth') or WebXR ('xr'). */
  | { type: 'track'; on: boolean; cameraId: string; source: PoseSource }
  | { type: 'calibrate' }
  | PoseMsg;

export interface PhoneConn {
  peerId: string;
  name: string;
  layerId?: string;
  cameraId?: string;
}

/**
 * Signaling server. Default: the free public PeerJS server. Set VITE_PEER_HOST (+ VITE_PEER_PORT,
 * VITE_PEER_PATH, VITE_PEER_SECURE) at build time to use a self-hosted `peer` server instead.
 */
export function peerOptions(env: Record<string, string | undefined> = import.meta.env): Record<string, unknown> {
  const host = env.VITE_PEER_HOST;
  if (!host) return { debug: 0 };
  return {
    debug: 0,
    host,
    // CI passes unset repository variables as empty strings, so '' counts as "not set".
    port: Number(env.VITE_PEER_PORT || 443),
    path: env.VITE_PEER_PATH || '/',
    secure: (env.VITE_PEER_SECURE || 'true') !== 'false',
  };
}

/** Peer ids are prefixed so the studio never answers an unrelated PeerJS client. */
export const PEER_PREFIX = 'ugcbs-';

export const newPeerId = (): string => `${PEER_PREFIX}${crypto.randomUUID().replace(/-/g, '')}`;

/** Link the phone opens: same app, phone mode, pointing at the studio's peer id. */
export function phoneUrl(hostId: string, href = window.location.href): string {
  const u = new URL(href);
  u.search = '';
  u.hash = `phone=${encodeURIComponent(hostId)}`;
  return u.toString();
}

/** Host peer id from a phone-mode URL hash, or null. Only well-formed ids are accepted. */
export function parsePhoneHash(hash: string): string | null {
  const m = /^#phone=([A-Za-z0-9-]{8,80})$/.exec(hash);
  return m && m[1].startsWith(PEER_PREFIX) ? m[1] : null;
}

let host: { peer: PeerType; id: string } | null = null;
const listeners = new Set<(conns: PhoneConn[]) => void>();
let conns: PhoneConn[] = [];
const dataByPeer = new Map<string, DataConnection>();

const emit = () => listeners.forEach((f) => f([...conns]));
export const onPhones = (f: (c: PhoneConn[]) => void) => {
  listeners.add(f);
  f([...conns]);
  return () => listeners.delete(f);
};

const cameraList = () => useStore.getState().scene.cameras.map((c) => ({ id: c.id, name: c.name }));

/** Starts (once) the studio-side peer and returns its id. */
export async function startHost(): Promise<string> {
  if (host) return host.id;
  const { Peer } = await import('peerjs');
  const id = newPeerId();
  const peer = new Peer(id, peerOptions());
  await new Promise<void>((resolve, reject) => {
    peer.once('open', () => resolve());
    peer.once('error', (e) => reject(e));
  });
  host = { peer, id };

  peer.on('connection', (dc: DataConnection) => {
    dataByPeer.set(dc.peer, dc);
    dc.on('open', () => dc.send({ type: 'cameras', cameras: cameraList() } satisfies PhoneMsg));
    dc.on('data', (raw) => {
      const msg = raw as PhoneMsg;
      const c = conns.find((x) => x.peerId === dc.peer);
      if (msg?.type === 'hello' && typeof msg.name === 'string') {
        if (!c) conns = [...conns, { peerId: dc.peer, name: msg.name.slice(0, 40) }];
        emit();
      } else if (isPoseMsg(msg)) {
        useTracking.getState().pose(dc.peer, msg);
      } else if (msg?.type === 'track') {
        const camOk = useStore.getState().scene.cameras.some((x) => x.id === msg.cameraId);
        if (msg.on && camOk && (msg.source === 'earth' || msg.source === 'xr')) {
          useTracking.getState().start(dc.peer, c?.name ?? 'Telefon', msg.cameraId, msg.source);
          const camName = useStore.getState().scene.cameras.find((x) => x.id === msg.cameraId)?.name;
          useStore.getState().notify(`${c?.name ?? 'Telefon'} → ${camName} hareket takibi (${msg.source === 'xr' ? 'AR 6DoF' : 'jiroskop'})`);
        } else useTracking.getState().stop(dc.peer);
        sendRecordingState(dc.peer);
      } else if (msg?.type === 'calibrate') {
        useTracking.getState().recalibrate(dc.peer);
      } else if (msg?.type === 'record' && typeof msg.on === 'boolean') {
        if (c?.layerId) {
          const layer = useMedia.getState().layers.find((l) => l.id === c.layerId);
          const isOn = useMedia.getState().clipRecording.includes(c.layerId);
          if (layer && msg.on !== isOn) toggleClipRecording(layer, useStore.getState().playhead);
        }
        if (useTracking.getState().tracks[dc.peer]) useTracking.getState().setRecording(dc.peer, msg.on);
        sendRecordingState(dc.peer);
      }
    });
    dc.on('close', () => {
      useTracking.getState().stop(dc.peer);
      dataByPeer.delete(dc.peer);
      conns = conns.filter((x) => x.peerId !== dc.peer);
      emit();
    });
  });

  peer.on('call', (call: MediaConnection) => {
    const meta = (call.metadata ?? {}) as { cameraId?: string; name?: string };
    const cameraId = useStore.getState().scene.cameras.some((c) => c.id === meta.cameraId) ? meta.cameraId : undefined;
    const name = typeof meta.name === 'string' ? meta.name.slice(0, 40) : 'Telefon';
    call.answer();
    call.on('stream', (stream) => {
      const known = conns.find((x) => x.peerId === call.peer);
      if (known?.layerId && useMedia.getState().layers.some((l) => l.id === known.layerId)) return;
      const layer = useMedia.getState().addStream(stream, 'phone', name, cameraId);
      conns = conns.some((x) => x.peerId === call.peer)
        ? conns.map((x) => (x.peerId === call.peer ? { ...x, layerId: layer.id, cameraId } : x))
        : [...conns, { peerId: call.peer, name, layerId: layer.id, cameraId }];
      emit();
      useStore.getState().notify(`${name} bağlandı${cameraId ? ` → ${useStore.getState().scene.cameras.find((c) => c.id === cameraId)?.name}` : ''}.`);
    });
  });

  // Tell phones when their clip or motion recording starts/stops (so the phone's button reflects it).
  useMedia.subscribe((s, prev) => {
    if (s.clipRecording !== prev.clipRecording) conns.forEach((c) => sendRecordingState(c.peerId));
  });
  useTracking.subscribe((s, prev) => {
    for (const id of Object.keys(s.tracks)) if (!!s.tracks[id].rec !== !!prev.tracks[id]?.rec) sendRecordingState(id);
  });
  return id;
}

export const hostId = (): string | null => host?.id ?? null;

/** Recording = a clip of this phone's video or a motion log of its tracking is being written. */
function sendRecordingState(peerId: string) {
  const c = conns.find((x) => x.peerId === peerId);
  const clip = !!c?.layerId && useMedia.getState().clipRecording.includes(c.layerId);
  const motion = !!useTracking.getState().tracks[peerId]?.rec;
  dataByPeer.get(peerId)?.send({ type: 'recording', on: clip || motion } satisfies PhoneMsg);
}

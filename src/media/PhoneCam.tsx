// src/media/PhoneCam.tsx
// Phone page (opened from the studio's QR): stream the camera, and/or drive the bound scene camera
// with the phone's motion — gyroscope (every phone, rotation) or WebXR AR (Android ARCore, 6DoF).
import { useEffect, useRef, useState } from 'react';
import type { DataConnection, MediaConnection, Peer as PeerType } from 'peerjs';
import { peerOptions, type PhoneMsg } from './phone';
import { Brand } from '../components/Brand';
import { quatFromDeviceOrientation, type PoseSource, type Quat } from '../motion/orientation';

type Facing = 'environment' | 'user';

/** Screen rotation in degrees. iOS before 16.4 has no screen.orientation, only window.orientation. */
export function screenAngle(): number {
  const so = typeof screen !== 'undefined' ? screen.orientation?.angle : undefined;
  if (typeof so === 'number') return so;
  const legacy = (window as unknown as { orientation?: number }).orientation;
  return typeof legacy === 'number' ? (legacy + 360) % 360 : 0;
}
/** Pose messages per second sent to the studio. */
const POSE_HZ = 30;

// Minimal WebXR typings (lib.dom has none); only what this page uses.
interface XRPoseLike {
  transform: { position: DOMPointReadOnly; orientation: DOMPointReadOnly };
}
interface XRFrameLike {
  getViewerPose(space: unknown): XRPoseLike | null;
  session: XRSessionLike;
}
interface XRSessionLike {
  requestReferenceSpace(type: string): Promise<unknown>;
  requestAnimationFrame(cb: (t: number, f: XRFrameLike) => void): number;
  updateRenderState(s: { baseLayer: unknown }): void;
  end(): Promise<void>;
  addEventListener(type: 'end', cb: () => void): void;
}
interface XRSystemLike {
  isSessionSupported(mode: string): Promise<boolean>;
  requestSession(mode: string, init: Record<string, unknown>): Promise<XRSessionLike>;
}
const xr = (): XRSystemLike | undefined => (navigator as unknown as { xr?: XRSystemLike }).xr;

export function PhoneCam({ hostId }: { hostId: string }) {
  const root = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [facing, setFacing] = useState<Facing>('environment');
  const [cameras, setCameras] = useState<{ id: string; name: string }[]>([]);
  const [cameraId, setCameraId] = useState('');
  const [status, setStatus] = useState('Stüdyoya bağlanılıyor…');
  const [connected, setConnected] = useState(false);
  const [live, setLive] = useState(false);
  const [recording, setRecording] = useState(false);
  const [tracking, setTracking] = useState<PoseSource | null>(null);
  const [arSupported, setArSupported] = useState(false);
  const [sent, setSent] = useState(0);
  const peerRef = useRef<PeerType | null>(null);
  const dataRef = useRef<DataConnection | null>(null);
  const callRef = useRef<MediaConnection | null>(null);
  const stopTrackRef = useRef<(() => void) | null>(null);
  const name = /iPhone|iPad/.test(navigator.userAgent) ? 'iPhone' : /Android/.test(navigator.userAgent) ? 'Android' : 'Telefon';
  const send = (m: PhoneMsg) => dataRef.current?.open && dataRef.current.send(m);

  useEffect(() => {
    void xr()?.isSessionSupported('immersive-ar').then(setArSupported).catch(() => setArSupported(false));
  }, []);

  // Camera preview (re-opened when switching front/back; paused during AR, which owns the camera).
  useEffect(() => {
    if (tracking === 'xr') return;
    let cancelled = false;
    let s: MediaStream | null = null;
    (async () => {
      try {
        s = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: facing, width: { ideal: 1080 }, height: { ideal: 1920 }, frameRate: { ideal: 30 } },
          audio: { echoCancellation: true, noiseSuppression: true },
        });
        if (cancelled) return s.getTracks().forEach((t) => t.stop());
        setStream(s);
        if (video.current) video.current.srcObject = s;
      } catch {
        setStatus('Kamera izni verilmedi ya da sayfa HTTPS değil. Hareket takibi yine de çalışır.');
      }
    })();
    return () => {
      cancelled = true;
      s?.getTracks().forEach((t) => t.stop());
    };
  }, [facing, tracking]);

  // Data channel to the studio.
  useEffect(() => {
    let peer: PeerType | null = null;
    (async () => {
      const { Peer } = await import('peerjs');
      peer = new Peer(peerOptions());
      peerRef.current = peer;
      peer.on('open', () => {
        const dc = peer!.connect(hostId, { reliable: true });
        dataRef.current = dc;
        dc.on('open', () => {
          dc.send({ type: 'hello', name } satisfies PhoneMsg);
          setConnected(true);
          setStatus('Bağlandı. Sahnedeki kamerayı seç; yayınla ve/veya hareket takibini başlat.');
        });
        dc.on('data', (raw) => {
          const msg = raw as PhoneMsg;
          if (msg?.type === 'cameras' && Array.isArray(msg.cameras)) {
            const list = msg.cameras.filter((c) => typeof c.id === 'string' && typeof c.name === 'string').slice(0, 200);
            setCameras(list);
            setCameraId((cur) => cur || list[0]?.id || '');
          } else if (msg?.type === 'recording') setRecording(!!msg.on);
        });
        dc.on('close', () => {
          setConnected(false);
          setLive(false);
          stopTrackRef.current?.();
          setStatus('Stüdyo bağlantısı kapandı. Stüdyoda QR’ı yeniden aç.');
        });
      });
      peer.on('error', () => setStatus('Stüdyoya ulaşılamadı. QR’ı stüdyoda yeniden açıp tekrar okut.'));
    })();
    return () => {
      stopTrackRef.current?.();
      peer?.destroy();
    };
  }, [hostId]);

  const goLive = () => {
    const peer = peerRef.current;
    if (!peer || !stream) return;
    callRef.current?.close();
    const camName = cameras.find((c) => c.id === cameraId)?.name;
    callRef.current = peer.call(hostId, stream, { metadata: { cameraId, name: camName ? `${name} · ${camName}` : name } });
    setLive(true);
    setStatus('Yayında. Görüntü stüdyoda Medya katmanı olarak görünüyor.');
  };

  /** Gyroscope: DeviceOrientation → quaternion, ~30 Hz. iOS asks for permission on this tap. */
  const startGyro = async () => {
    const DOE = window.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<'granted' | 'denied'> } | undefined;
    if (DOE?.requestPermission) {
      const res = await DOE.requestPermission().catch(() => 'denied');
      if (res !== 'granted') return setStatus('Hareket sensörü izni verilmedi (Ayarlar → Safari → Hareket ve Yönlendirme).');
    }
    let last = 0;
    let got = false;
    const onOrient = (e: DeviceOrientationEvent) => {
      if (e.alpha === null || e.beta === null || e.gamma === null) return;
      got = true;
      const now = performance.now();
      if (now - last < 1000 / POSE_HZ) return;
      last = now;
      const angle = screenAngle();
      const q = quatFromDeviceOrientation(e.alpha, e.beta, e.gamma, angle);
      send({ type: 'pose', t: now / 1000, q, src: 'earth' });
      setSent((n) => n + 1);
    };
    window.addEventListener('deviceorientation', onOrient);
    send({ type: 'track', on: true, cameraId, source: 'earth' });
    setTracking('earth');
    setStatus('Jiroskop takibi açık: telefonu çevir, sahnedeki kamera da dönsün.');
    window.setTimeout(() => {
      if (!got) setStatus('Jiroskop verisi gelmiyor: bu cihazda/ tarayıcıda hareket sensörü yok ya da kapalı.');
    }, 1500);
    stopTrackRef.current = () => {
      window.removeEventListener('deviceorientation', onOrient);
      send({ type: 'track', on: false, cameraId, source: 'earth' });
      setTracking(null);
    };
  };

  /** WebXR AR: viewer pose (metres + quaternion) from ARCore, ~30 Hz. Video stream is paused. */
  const startAr = async () => {
    const sys = xr();
    if (!sys) return;
    callRef.current?.close();
    setLive(false);
    stream?.getTracks().forEach((t) => t.stop());
    try {
      const session = await sys.requestSession('immersive-ar', { requiredFeatures: ['local'], optionalFeatures: ['dom-overlay'], domOverlay: { root: root.current } });
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl', { xrCompatible: true } as WebGLContextAttributes) as WebGLRenderingContext;
      const Layer = (window as unknown as { XRWebGLLayer: new (s: unknown, g: WebGLRenderingContext) => { framebuffer: WebGLFramebuffer | null } }).XRWebGLLayer;
      const layer = new Layer(session, gl);
      session.updateRenderState({ baseLayer: layer });
      const space = await session.requestReferenceSpace('local');
      let last = 0;
      const onFrame = (t: number, frame: XRFrameLike) => {
        frame.session.requestAnimationFrame(onFrame);
        gl.bindFramebuffer(gl.FRAMEBUFFER, layer.framebuffer);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        if (t - last < 1000 / POSE_HZ) return;
        last = t;
        const pose = frame.getViewerPose(space);
        if (!pose) return;
        const { position: p, orientation: o } = pose.transform;
        send({ type: 'pose', t: t / 1000, q: [o.x, o.y, o.z, o.w] as Quat, p: [p.x, p.y, p.z], src: 'xr' });
        setSent((n) => n + 1);
      };
      session.requestAnimationFrame(onFrame);
      send({ type: 'track', on: true, cameraId, source: 'xr' });
      setTracking('xr');
      setStatus('AR takibi açık: yürü, eğil, dön — sahnedeki kamera konumuyla birlikte hareket eder.');
      const end = () => {
        send({ type: 'track', on: false, cameraId, source: 'xr' });
        setTracking(null);
        setStatus('AR takibi bitti.');
      };
      session.addEventListener('end', end);
      stopTrackRef.current = () => void session.end().catch(end);
    } catch {
      setStatus('AR oturumu açılamadı (ARCore destekli Android + Chrome gerekir).');
    }
  };

  const stopTracking = () => {
    stopTrackRef.current?.();
    stopTrackRef.current = null;
  };

  const toggleRecord = () => send({ type: 'record', on: !recording });

  return (
    <div className="phone" ref={root}>
      <header className="phone-head">
        <Brand compact />
        <strong>UGC Blocking Studio · Telefon kamera</strong>
        <span className="muted small" role="status">{status}</span>
      </header>
      {tracking !== 'xr' && <video ref={video} className={`phone-preview ${facing === 'user' ? 'mirror' : ''}`} autoPlay playsInline muted />}
      <div className="phone-controls">
        <label className="text">
          <span>Sahnedeki kamera</span>
          <select value={cameraId} onChange={(e) => setCameraId(e.target.value)} disabled={live || !!tracking || !cameras.length}>
            {cameras.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </label>

        {tracking !== 'xr' && (
          <div className="seg" role="group" aria-label="Kamera yönü">
            <button type="button" aria-pressed={facing === 'environment'} className={facing === 'environment' ? 'on' : ''} onClick={() => setFacing('environment')} disabled={live}>Arka</button>
            <button type="button" aria-pressed={facing === 'user'} className={facing === 'user' ? 'on' : ''} onClick={() => setFacing('user')} disabled={live}>Ön</button>
          </div>
        )}
        {!live && tracking !== 'xr' && (
          <button type="button" className="wide" onClick={goLive} disabled={!stream || !connected}>📹 Görüntüyü yayınla</button>
        )}

        <h4 className="phone-sub">Hareket takibi → {cameras.find((c) => c.id === cameraId)?.name ?? 'kamera'}</h4>
        {!tracking ? (
          <div className="seg" role="group" aria-label="Takip modu">
            <button type="button" onClick={() => void startGyro()} disabled={!connected || !cameraId}>🧭 Jiroskop (dönüş)</button>
            {arSupported && <button type="button" onClick={() => void startAr()} disabled={!connected || !cameraId}>📍 AR 6DoF (konum + dönüş)</button>}
          </div>
        ) : (
          <div className="seg" role="group" aria-label="Takip">
            <button type="button" onClick={() => send({ type: 'calibrate' })}>⟲ Sıfırla</button>
            <button type="button" className="danger" onClick={stopTracking}>■ Takibi durdur</button>
          </div>
        )}
        {tracking && <p className="muted small">{tracking === 'xr' ? 'AR 6DoF' : 'Jiroskop'} · {sent} poz gönderildi. “Sıfırla”: telefonun şu anki duruşu, kameranın şu anki açısı olur.</p>}
        {!arSupported && !tracking && <p className="muted small">AR 6DoF (konumla birlikte) bu cihazda yok; ARCore destekli Android + Chrome gerekir. Jiroskop her telefonda çalışır.</p>}

        <a className="phone-link small" href="#test">Bu telefon uyumlu mu? Cihaz testi →</a>
        <a className="phone-link small" href="#feedback">Geri bildirim gönder →</a>
        {(live || tracking) && (
          <button type="button" className={recording ? 'danger wide' : 'primary wide'} onClick={toggleRecord}>
            {recording ? '■ Kaydı bitir' : `● Kaydet (${[live && 'video', tracking && 'hareket logu'].filter(Boolean).join(' + ')})`}
          </button>
        )}
      </div>
    </div>
  );
}

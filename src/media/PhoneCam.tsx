// src/media/PhoneCam.tsx
// Phone page (opened from the studio's QR): pick a camera, pick the scene camera, stream, record.
import { useEffect, useRef, useState } from 'react';
import type { DataConnection, MediaConnection, Peer as PeerType } from 'peerjs';
import { peerOptions, type PhoneMsg } from './phone';

type Facing = 'environment' | 'user';

export function PhoneCam({ hostId }: { hostId: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [facing, setFacing] = useState<Facing>('environment');
  const [cameras, setCameras] = useState<{ id: string; name: string }[]>([]);
  const [cameraId, setCameraId] = useState('');
  const [status, setStatus] = useState('Stüdyoya bağlanılıyor…');
  const [live, setLive] = useState(false);
  const [recording, setRecording] = useState(false);
  const peerRef = useRef<PeerType | null>(null);
  const dataRef = useRef<DataConnection | null>(null);
  const callRef = useRef<MediaConnection | null>(null);
  const name = /iPhone|iPad/.test(navigator.userAgent) ? 'iPhone' : /Android/.test(navigator.userAgent) ? 'Android' : 'Telefon';

  // Camera preview (re-opened when switching front/back).
  useEffect(() => {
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
        setStatus('Kamera izni verilmedi ya da sayfa HTTPS değil.');
      }
    })();
    return () => {
      cancelled = true;
      s?.getTracks().forEach((t) => t.stop());
    };
  }, [facing]);

  // Data channel to the studio: camera list in, record commands out.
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
          setStatus('Bağlandı. Kamerayı seç ve yayınla.');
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
          setStatus('Stüdyo bağlantısı kapandı. Stüdyoda QR’ı yeniden aç.');
          setLive(false);
        });
      });
      peer.on('error', () => setStatus('Stüdyoya ulaşılamadı. QR’ı stüdyoda yeniden açıp tekrar okut.'));
    })();
    return () => peer?.destroy();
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

  const toggleRecord = () => dataRef.current?.send({ type: 'record', on: !recording } satisfies PhoneMsg);

  return (
    <div className="phone">
      <header className="phone-head">
        <strong>UGC Blocking Studio · Telefon kamera</strong>
        <span className="muted small">{status}</span>
      </header>
      <video ref={video} className={`phone-preview ${facing === 'user' ? 'mirror' : ''}`} autoPlay playsInline muted />
      <div className="phone-controls">
        <div className="seg" role="group" aria-label="Kamera yönü">
          <button type="button" aria-pressed={facing === 'environment'} className={facing === 'environment' ? 'on' : ''} onClick={() => setFacing('environment')} disabled={live}>Arka</button>
          <button type="button" aria-pressed={facing === 'user'} className={facing === 'user' ? 'on' : ''} onClick={() => setFacing('user')} disabled={live}>Ön</button>
        </div>
        <label className="text">
          <span>Sahnedeki kamera</span>
          <select value={cameraId} onChange={(e) => setCameraId(e.target.value)} disabled={live || !cameras.length}>
            <option value="">Tüm kameralar</option>
            {cameras.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </label>
        {!live ? (
          <button type="button" className="primary wide" onClick={goLive} disabled={!stream || !dataRef.current}>Yayınla</button>
        ) : (
          <button type="button" className={recording ? 'danger wide' : 'primary wide'} onClick={toggleRecord}>
            {recording ? '■ Kaydı bitir' : '● Kaydet (stüdyo timeline’ına)'}
          </button>
        )}
      </div>
    </div>
  );
}

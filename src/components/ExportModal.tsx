// src/components/ExportModal.tsx
// Offline (frame-accurate) MP4 render of the timeline via WebCodecs + mediabunny. Runs fully in the browser.
import { useEffect, useRef, useState } from 'react';
import { BufferTarget, CanvasSource, getFirstEncodableVideoCodec, Mp4OutputFormat, Output, QUALITY_HIGH, QUALITY_MEDIUM } from 'mediabunny';
import { useStore } from '../store';
import { captureApi } from '../lib/capture';
import { evalShot, shotAt, shotStart, totalDuration } from '../lib/shots';
import { aspectRatio } from '../lib/lens';
import { downloadBlob, slug } from '../lib/api';
import type { Aspect } from '../types';

type Scope = 'all' | 'shot';
type Res = 720 | 1080;

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

export function ExportModal() {
  const close = () => useStore.getState().setExportOpen(false);
  const scene = useStore((s) => s.scene);
  const activeShotId = useStore((s) => s.activeShotId);
  const [scope, setScope] = useState<Scope>('all');
  const [res, setRes] = useState<Res>(720);
  const [fps, setFps] = useState<24 | 30>(30);
  const [style, setStyle] = useState<'grey' | 'sketch'>('grey');
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ url: string; name: string; size: number } | null>(null);
  const cancelRef = useRef(false);

  const active = scene.shots.find((s) => s.id === activeShotId);
  const firstCam = scene.cameras.find((c) => c.id === (scope === 'shot' && active ? active.cameraId : scene.shots[0]?.cameraId));
  const aspect: Aspect = firstCam?.aspect ?? '9:16';
  const ar = aspectRatio(aspect);
  // Even dimensions (H.264 requirement); short side = res.
  const W = Math.round((ar < 1 ? res : res * ar) / 2) * 2;
  const H = Math.round((ar < 1 ? res / ar : res) / 2) * 2;
  const from = scope === 'shot' && active ? shotStart(scene.shots, active.id) : 0;
  const dur = scope === 'shot' && active ? active.duration : totalDuration(scene.shots);
  const frames = Math.max(1, Math.round(dur * fps));

  useEffect(() => () => {
    if (result) URL.revokeObjectURL(result.url);
  }, [result]);

  const run = async () => {
    setError(null);
    setResult(null);
    cancelRef.current = false;
    const st = useStore.getState();
    const prevSketch = st.viewSketch;
    st.stop();
    st.setViewSketch(style === 'sketch');
    setProgress(0);
    await nextFrame();
    await nextFrame();
    let output: Output | null = null;
    try {
      if (typeof VideoEncoder === 'undefined') throw new Error('Bu tarayıcı WebCodecs desteklemiyor. Chrome, Edge veya Safari 17+ kullan.');
      const capture = captureApi.fn;
      if (!capture) throw new Error('Kamera görünümü hazır değil.');
      const codec = await getFirstEncodableVideoCodec(['avc', 'vp9', 'av1'], { width: W, height: H, quality: res === 1080 ? QUALITY_HIGH : QUALITY_MEDIUM });
      if (!codec) throw new Error('Bu çözünürlükte MP4 kodlayıcı bulunamadı. 720p dene.');

      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('2D canvas yok');

      output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
      const source = new CanvasSource(canvas, { codec, quality: res === 1080 ? QUALITY_HIGH : QUALITY_MEDIUM, keyFrameInterval: 1 });
      output.addVideoTrack(source, { frameRate: fps });
      await output.start();

      const doc = useStore.getState().scene;
      for (let i = 0; i < frames; i++) {
        if (cancelRef.current) throw new Error('İptal edildi.');
        const t = Math.min(from + i / fps, from + dur - 1e-4);
        const hit = shotAt(doc.shots, t);
        const cam = hit && doc.cameras.find((c) => c.id === hit.shot.cameraId);
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, W, H);
        if (hit && cam) {
          const pose = evalShot(hit.shot, cam, hit.local);
          const camAr = aspectRatio(cam.aspect);
          // Render at the camera's own aspect, then letterbox into the export frame.
          const fw = camAr >= W / H ? W : Math.round(H * camAr);
          const img = capture({ position: pose.position, target: pose.target, rollDeg: pose.rollDeg }, pose.focalMm, cam.aspect, fw, 1);
          const dh = Math.round(fw / camAr);
          ctx.drawImage(img, Math.round((W - fw) / 2), Math.round((H - dh) / 2), fw, dh);
        }
        await source.add(i / fps, 1 / fps);
        if (i % 3 === 0) {
          setProgress(i / frames);
          await nextFrame(); // keep the UI responsive
        }
      }
      await output.finalize();
      const buf = (output.target as BufferTarget).buffer;
      if (!buf) throw new Error('Video oluşturulamadı.');
      const blob = new Blob([buf], { type: 'video/mp4' });
      const name = `${slug(doc.name)}${scope === 'shot' && active ? `-shot-${slug(active.title)}` : ''}-${H}p.mp4`;
      setResult({ url: URL.createObjectURL(blob), name, size: blob.size });
      setProgress(1);
    } catch (e) {
      try {
        if (output && output.state !== 'finalized' && output.state !== 'canceled') await output.cancel();
      } catch {
        /* ignore */
      }
      setError(e instanceof Error ? e.message : String(e));
      setProgress(null);
    } finally {
      useStore.getState().setViewSketch(prevSketch);
    }
  };

  const busy = progress !== null && progress < 1 && !error;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Video export">
      <div className="modal small-modal">
        <div className="modal-head">
          <strong>MP4 export</strong>
          <div className="spacer" />
          <button type="button" onClick={() => { cancelRef.current = true; close(); }} aria-label="Kapat">✕</button>
        </div>
        <div className="modal-body export-body">
          <div className="export-grid">
            <span className="muted">Kapsam</span>
            <div className="seg">
              <button type="button" className={scope === 'all' ? 'on' : ''} disabled={busy} onClick={() => setScope('all')}>Tüm timeline</button>
              <button type="button" className={scope === 'shot' ? 'on' : ''} disabled={busy || !active} onClick={() => setScope('shot')}>Aktif shot</button>
            </div>
            <span className="muted">Çözünürlük</span>
            <div className="seg">
              <button type="button" className={res === 720 ? 'on' : ''} disabled={busy} onClick={() => setRes(720)}>720p</button>
              <button type="button" className={res === 1080 ? 'on' : ''} disabled={busy} onClick={() => setRes(1080)}>1080p</button>
            </div>
            <span className="muted">FPS</span>
            <div className="seg">
              <button type="button" className={fps === 24 ? 'on' : ''} disabled={busy} onClick={() => setFps(24)}>24</button>
              <button type="button" className={fps === 30 ? 'on' : ''} disabled={busy} onClick={() => setFps(30)}>30</button>
            </div>
            <span className="muted">Görünüm</span>
            <div className="seg">
              <button type="button" className={style === 'grey' ? 'on' : ''} disabled={busy} onClick={() => setStyle('grey')}>Gri kutu</button>
              <button type="button" className={style === 'sketch' ? 'on' : ''} disabled={busy} onClick={() => setStyle('sketch')}>Eskiz</button>
            </div>
          </div>
          <div className="muted small">
            {W}×{H} · {dur.toFixed(1)} sn · {frames} kare · format {aspect}. Farklı formattaki kameralar letterbox ile sığdırılır. Render tarayıcıda yapılır; sunucuya bir şey gönderilmez.
          </div>
          {progress !== null && (
            <div className="progress" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}>
              <div style={{ width: `${Math.round(progress * 100)}%` }} />
            </div>
          )}
          {error && <div className="error">{error}</div>}
          {result && (
            <div className="export-result">
              <video src={result.url} controls playsInline style={{ maxHeight: '40vh', maxWidth: '100%' }} />
              <div className="muted small">{(result.size / 1024 / 1024).toFixed(2)} MB</div>
            </div>
          )}
          <div className="btns">
            {!busy && (
              <button type="button" className="primary" onClick={run} disabled={!scene.shots.length}>
                {result ? 'Tekrar render' : 'Render et'}
              </button>
            )}
            {busy && (
              <button type="button" onClick={() => (cancelRef.current = true)}>
                İptal ({Math.round((progress ?? 0) * 100)}%)
              </button>
            )}
            {result && (
              <button type="button" onClick={() => fetch(result.url).then((r) => r.blob()).then((b) => downloadBlob(b, result.name))}>
                MP4 indir
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

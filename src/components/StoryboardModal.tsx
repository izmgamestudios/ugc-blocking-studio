// src/components/StoryboardModal.tsx
import { useEffect, useState } from 'react';
import { useStore } from '../store';
import { captureApi } from '../lib/capture';
import { evalMove } from '../lib/moves';
import { buildStoryboardSheet, type StoryFrame } from '../lib/storyboard';
import { downloadBlob, slug } from '../lib/api';

const nextFrames = (n: number) =>
  new Promise<void>((resolve) => {
    let i = 0;
    const tick = () => (++i >= n ? resolve() : requestAnimationFrame(tick));
    requestAnimationFrame(tick);
  });

type Style = 'sketch' | 'grey';
type Moment = 'start' | 'end';

export function StoryboardModal() {
  const close = () => useStore.getState().setStoryboardOpen(false);
  const [style, setStyle] = useState<Style>('sketch');
  const [moment, setMoment] = useState<Moment>('start');
  const [sheet, setSheet] = useState<HTMLCanvasElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setBusy(true);
      setError(null);
      const st = useStore.getState();
      const prevSketch = st.viewSketch;
      const prevShot = st.activeShotId;
      st.stop();
      st.setViewSketch(style === 'sketch');
      await nextFrames(4);
      try {
        const capture = captureApi.fn;
        if (!capture) throw new Error('Kamera görünümü hazır değil (en az bir kamera gerekli).');
        const doc = useStore.getState().scene;
        const frames: StoryFrame[] = [];
        for (const shot of doc.shots) {
          const camera = doc.cameras.find((c) => c.id === shot.cameraId);
          if (!camera) continue;
          const pose = evalMove({ position: camera.position, target: camera.target }, shot.move, shot.amount, moment === 'end' ? 1 : 0);
          frames.push({ shot, camera, image: capture(pose, camera.focalMm, camera.aspect, 360) });
        }
        if (!frames.length) throw new Error('Kameraya bağlı shot bulunamadı.');
        const out = buildStoryboardSheet(doc, frames);
        if (!cancelled) setSheet(out);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      } finally {
        const s2 = useStore.getState();
        s2.setViewSketch(prevSketch);
        if (prevShot !== s2.activeShotId) s2.setActiveShot(prevShot);
        if (!cancelled) setBusy(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [style, moment]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const name = slug(useStore.getState().scene.name);

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Storyboard">
      <div className="modal">
        <div className="modal-head">
          <strong>Storyboard</strong>
          <div className="seg">
            <button type="button" className={style === 'sketch' ? 'on' : ''} onClick={() => setStyle('sketch')}>Eskiz</button>
            <button type="button" className={style === 'grey' ? 'on' : ''} onClick={() => setStyle('grey')}>Gri kutu</button>
          </div>
          <div className="seg">
            <button type="button" className={moment === 'start' ? 'on' : ''} onClick={() => setMoment('start')}>Başlangıç karesi</button>
            <button type="button" className={moment === 'end' ? 'on' : ''} onClick={() => setMoment('end')}>Bitiş karesi</button>
          </div>
          <div className="spacer" />
          <button
            type="button"
            className="primary"
            disabled={!sheet || busy}
            onClick={() => sheet?.toBlob((b) => b && downloadBlob(b, `storyboard-${name}.png`), 'image/png')}
          >
            PNG indir
          </button>
          <button
            type="button"
            onClick={() => {
              const doc = useStore.getState().scene;
              downloadBlob(new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' }), `${name}.scene.json`);
            }}
          >
            Sahne JSON
          </button>
          <button type="button" onClick={close} aria-label="Kapat">✕</button>
        </div>
        <div className="modal-body">
          {busy && <div className="muted">Kareler render ediliyor…</div>}
          {error && <div className="error">{error}</div>}
          {sheet && !busy && <img src={sheet.toDataURL('image/png')} alt="Storyboard önizlemesi" />}
        </div>
      </div>
    </div>
  );
}

// src/media/MediaPanel.tsx
// Sidebar "Medya" tab: add video/image/webcam/phone layers, order them (top = front), and edit
// timing, placement, mask, green screen and background removal per layer.
import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store';
import { useUi } from '../ui';
import { NumField, RangeField } from '../components/Fields';
import { addWebcam, MAX_VIDEO_BYTES, useMedia } from './store';
import { startCompositeRecording, stopCompositeRecording, toggleClipRecording } from './MediaOverlay';
import { loadSegmenter, segmenterReady } from './segmenter';
import { downloadBlob, slug } from '../lib/api';
import { totalDuration } from '../lib/shots';
import { fmtTime, isLive } from './sync';
import type { KeyMode, MaskShape, MediaLayer } from './types';
import { MotionPanel } from '../motion/MotionPanel';

const KIND_LABEL = { file: 'Dosya', webcam: 'Webcam', phone: 'Telefon' } as const;

export function MediaPanel() {
  const layers = useMedia((s) => s.layers);
  const selectedId = useMedia((s) => s.selectedLayerId);
  const recording = useMedia((s) => s.recording);
  const cameras = useStore((s) => s.scene.cameras);
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const sel = layers.find((l) => l.id === selectedId);
  const notify = (m: string) => useStore.getState().notify(m);
  const currentCam = () => {
    const st = useStore.getState();
    const shot = st.scene.shots.find((x) => x.id === st.activeShotId);
    return shot?.cameraId;
  };

  const onFiles = (files: FileList | null) => {
    if (!files) return;
    const media = useMedia.getState();
    const at = useStore.getState().playhead;
    for (const f of Array.from(files)) {
      if (f.size > MAX_VIDEO_BYTES) notify(`${f.name}: 1 GB sınırını aşıyor.`);
      else if (!media.addFile(f, at, currentCam())) notify(`${f.name}: video ya da görsel değil.`);
    }
  };

  const onWebcam = async () => {
    setBusy('webcam');
    try {
      await addWebcam(currentCam());
    } catch (e) {
      notify(e instanceof DOMException && e.name === 'NotAllowedError' ? 'Kamera izni verilmedi.' : 'Kamera açılamadı (HTTPS ve izin gerekli).');
    } finally {
      setBusy(null);
    }
  };

  const onRecord = async () => {
    const st = useStore.getState();
    if (recording) {
      stopCompositeRecording();
      st.stop();
      return;
    }
    const frame = document.querySelector<HTMLElement>('.camview-frame');
    if (!frame) return notify('Önce sağ panelde kamera görünümü açık olmalı.');
    useMedia.getState().setRecording(true);
    let done: Promise<Blob>;
    try {
      done = startCompositeRecording(frame);
    } catch (e) {
      useMedia.getState().setRecording(false);
      return notify(e instanceof Error ? e.message : 'Kayıt başlatılamadı.');
    }
    if (totalDuration(st.scene.shots) > 0) st.playSequence();
    // Stop with the timeline when it reaches its end.
    const unsub = useStore.subscribe((s, prev) => {
      if (prev.playing && !s.playing) stopCompositeRecording();
    });
    try {
      const blob = await done.catch((e: unknown) => {
        notify(e instanceof Error ? e.message : 'Kayıt başlatılamadı.');
        return null;
      });
      if (!blob) return;
      downloadBlob(blob, `${slug(st.scene.name)}-kompozit.${blob.type.includes('mp4') ? 'mp4' : 'webm'}`);
      notify('Kompozit kayıt indirildi.');
    } finally {
      unsub();
      useMedia.getState().setRecording(false);
    }
  };

  return (
    <div className="inspector media-panel">
      <div className="btns">
        <button type="button" onClick={() => fileRef.current?.click()}>+ Video / görsel</button>
        <button type="button" onClick={onWebcam} disabled={busy === 'webcam'}>+ Webcam</button>
        <button type="button" onClick={() => useUi.getState().setPhoneOpen(true)}>📱 Telefon (QR)</button>
        <input ref={fileRef} id="media-file-input" type="file" accept="video/*,image/*" multiple hidden onChange={(e) => { onFiles(e.target.files); e.target.value = ''; }} />
      </div>
      <button type="button" className={recording ? 'danger wide' : 'primary wide'} onClick={onRecord} disabled={!layers.length && !recording}>
        {recording ? '■ Kaydı durdur ve indir' : '● Kompozit kayıt (timeline’ı oynatır)'}
      </button>
      <p className="muted small">
        Medya bu oturumda kalır, sahne JSON’una ve tarayıcı belleğine kaydedilmez. Üstteki katman öndedir. Kameraya bağlı katman yalnızca o kamera ekrandayken görünür.
      </p>

      <ul className="media-list" aria-label="Medya katmanları">
        {[...layers].reverse().map((l) => (
          <li key={l.id}>
            <div className={`media-row ${l.id === selectedId ? 'sel' : ''} ${l.visible ? '' : 'hidden'}`}>
              <button type="button" className="ghost mini" aria-pressed={l.visible} title={l.visible ? 'Gizle' : 'Göster'} onClick={() => useMedia.getState().update(l.id, { visible: !l.visible })}>
                {l.visible ? '👁' : '◌'}
              </button>
              <button type="button" className="media-name ghost" onClick={() => useMedia.getState().select(l.id)}>
                <span>{l.name}</span>
                <span className="muted small">
                  {KIND_LABEL[l.kind]}
                  {isLive(l) ? ' · canlı' : ` · ${fmtTime(l.start)}–${fmtTime(l.start + l.duration)}`}
                  {l.cameraId ? ` · ${cameras.find((c) => c.id === l.cameraId)?.name ?? '?'}` : ''}
                  {l.key.mode === 'chroma' ? ' · green screen' : l.key.mode === 'segment' ? ' · arka plan silindi' : ''}
                  {l.mask.shape !== 'none' ? ' · maske' : ''}
                </span>
              </button>
              <button type="button" className="ghost mini" title="Öne al" onClick={() => useMedia.getState().move(l.id, 1)}>↑</button>
              <button type="button" className="ghost mini" title="Arkaya al" onClick={() => useMedia.getState().move(l.id, -1)}>↓</button>
              <button type="button" className="ghost mini danger" title="Sil" onClick={() => useMedia.getState().remove(l.id)}>✕</button>
            </div>
          </li>
        ))}
        {!layers.length && <li className="muted small">Henüz katman yok. Video ekle, webcam aç ya da telefonu QR ile bağla.</li>}
      </ul>

      {sel && <LayerProps l={sel} />}
      <MotionPanel />
    </div>
  );
}

function LayerProps({ l }: { l: MediaLayer }) {
  const cameras = useStore((s) => s.scene.cameras);
  const clipRecording = useMedia((s) => s.clipRecording.includes(l.id));
  const [segState, setSegState] = useState(segmenterReady() ? 'hazır' : '');
  const up = (patch: Partial<MediaLayer>) => useMedia.getState().update(l.id, patch);
  const mask = (patch: Partial<MediaLayer['mask']>) => up({ mask: { ...l.mask, ...patch } });
  const key = (patch: Partial<MediaLayer['key']>) => up({ key: { ...l.key, ...patch } });

  useEffect(() => {
    if (l.key.mode !== 'segment' || segmenterReady()) return;
    setSegState('model yükleniyor…');
    loadSegmenter()
      .then(() => setSegState('hazır'))
      .catch(() => setSegState('yüklenemedi (WebGL / WASM desteği gerekli)'));
  }, [l.key.mode]);

  return (
    <div className="media-props">
      <h4>{l.name}</h4>
      <label className="text">
        <span>Kamera</span>
        <select value={l.cameraId ?? ''} onChange={(e) => up({ cameraId: e.target.value || undefined })}>
          <option value="">Tüm kameralar</option>
          {cameras.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
      </label>

      {isLive(l) ? (
        <button type="button" className={clipRecording ? 'danger' : ''} onClick={() => toggleClipRecording(l, useStore.getState().playhead)}>
          {clipRecording ? '■ Klip kaydını bitir' : '● Canlıyı klibe kaydet (playhead’den)'}
        </button>
      ) : (
        <div className="row">
          <NumField label="Başlangıç (sn)" value={l.start} min={0} step={0.1} onChange={(v) => up({ start: Math.max(0, v) })} />
          <NumField label="Kırp baştan" value={l.trimIn} min={0} step={0.1} onChange={(v) => up({ trimIn: Math.max(0, v) })} />
          <NumField label="Süre" value={l.duration} min={0.1} step={0.1} onChange={(v) => up({ duration: Math.max(0.1, v) })} />
        </div>
      )}
      {!isLive(l) && (
        <button type="button" className="mini" onClick={() => up({ start: useStore.getState().playhead })}>Playhead’e taşı</button>
      )}

      <h4>Yerleşim</h4>
      <RangeField label="Opaklık" value={Math.round(l.opacity * 100)} min={0} max={100} step={1} unit="%" onChange={(v) => up({ opacity: v / 100 })} />
      <RangeField label="Ölçek" value={Math.round(l.scale * 100)} min={10} max={300} step={1} unit="%" onChange={(v) => up({ scale: v / 100 })} />
      <RangeField label="X" value={Math.round(l.x * 100)} min={-50} max={150} step={1} unit="%" onChange={(v) => up({ x: v / 100 })} />
      <RangeField label="Y" value={Math.round(l.y * 100)} min={-50} max={150} step={1} unit="%" onChange={(v) => up({ y: v / 100 })} />
      <div className="checks">
        <label><input type="checkbox" checked={l.flip} onChange={(e) => up({ flip: e.target.checked })} /> Ayna (yatay çevir)</label>
        {!l.image && <label><input type="checkbox" checked={!l.muted} onChange={(e) => up({ muted: !e.target.checked })} /> Ses açık (kayda girer)</label>}
      </div>

      <h4>Maske</h4>
      <div className="seg" role="group" aria-label="Maske şekli">
        {(['none', 'rect', 'ellipse'] as MaskShape[]).map((m) => (
          <button key={m} type="button" aria-pressed={l.mask.shape === m} className={l.mask.shape === m ? 'on' : ''} onClick={() => mask({ shape: m })}>
            {m === 'none' ? 'Yok' : m === 'rect' ? 'Dikdörtgen' : 'Elips'}
          </button>
        ))}
      </div>
      {l.mask.shape !== 'none' && (
        <>
          <RangeField label="Sol" value={Math.round(l.mask.x * 100)} min={0} max={100} step={1} unit="%" onChange={(v) => mask({ x: v / 100 })} />
          <RangeField label="Üst" value={Math.round(l.mask.y * 100)} min={0} max={100} step={1} unit="%" onChange={(v) => mask({ y: v / 100 })} />
          <RangeField label="Genişlik" value={Math.round(l.mask.w * 100)} min={1} max={100} step={1} unit="%" onChange={(v) => mask({ w: v / 100 })} />
          <RangeField label="Yükseklik" value={Math.round(l.mask.h * 100)} min={1} max={100} step={1} unit="%" onChange={(v) => mask({ h: v / 100 })} />
          <RangeField label="Yumuşak kenar" value={Math.round(l.mask.feather * 1000) / 10} min={0} max={20} step={0.5} unit="%" onChange={(v) => mask({ feather: v / 100 })} />
          <label className="checks"><input type="checkbox" checked={l.mask.invert} onChange={(e) => mask({ invert: e.target.checked })} /> Maskeyi ters çevir</label>
        </>
      )}

      <h4>Arka plan</h4>
      <div className="seg" role="group" aria-label="Arka plan">
        {(['none', 'chroma', 'segment'] as KeyMode[]).map((m) => (
          <button key={m} type="button" aria-pressed={l.key.mode === m} className={l.key.mode === m ? 'on' : ''} disabled={m === 'segment' && !!l.image} onClick={() => key({ mode: m })}>
            {m === 'none' ? 'Yok' : m === 'chroma' ? 'Green screen' : 'Arka planı sil (AI)'}
          </button>
        ))}
      </div>
      {l.key.mode === 'chroma' && (
        <>
          <label className="text">
            <span>Anahtar renk</span>
            <input type="color" value={l.key.color} onChange={(e) => key({ color: e.target.value })} />
          </label>
          <RangeField label="Benzerlik" value={Math.round(l.key.similarity * 100)} min={0} max={100} step={1} unit="%" onChange={(v) => key({ similarity: v / 100 })} />
          <RangeField label="Yumuşaklık" value={Math.round(l.key.smoothness * 100)} min={0} max={100} step={1} unit="%" onChange={(v) => key({ smoothness: v / 100 })} />
          <RangeField label="Yeşil taşma temizliği" value={Math.round(l.key.spill * 100)} min={0} max={100} step={1} unit="%" onChange={(v) => key({ spill: v / 100 })} />
        </>
      )}
      {l.key.mode === 'segment' && (
        <>
          <RangeField label="Eşik" value={Math.round(l.key.threshold * 100)} min={5} max={95} step={1} unit="%" onChange={(v) => key({ threshold: v / 100 })} />
          <p className="muted small">
            Model: {segState || 'hazır'} · MediaPipe Selfie Segmenter (Apache-2.0), tamamen tarayıcıda çalışır; görüntü hiçbir sunucuya gitmez. Kişiyi tutar, geri kalanı siler.
          </p>
        </>
      )}
    </div>
  );
}

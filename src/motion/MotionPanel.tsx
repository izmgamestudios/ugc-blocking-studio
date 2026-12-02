// src/motion/MotionPanel.tsx
// Medya tab section: phones driving scene cameras live, and the motion logs saved in the scene.
import { useStore } from '../store';
import { useUi } from '../ui';
import { useTracking } from './tracking';
import { logDuration } from './log';
import { exportCmrtdz, pickCmrtdzFile } from '../lib/fileActions';
import type { MotionLog } from '../types';

/** Stable empty list: a fresh [] from a Zustand selector re-renders forever (React error #185). */
const NO_LOGS: MotionLog[] = [];

export function MotionPanel() {
  const tracks = useTracking((s) => s.tracks);
  const logs = useStore((s) => s.scene.motionLogs ?? NO_LOGS);
  const cameras = useStore((s) => s.scene.cameras);
  const camName = (id: string) => cameras.find((c) => c.id === id)?.name ?? '—';
  const live = Object.values(tracks);

  return (
    <section className="motion-panel" aria-labelledby="motion-title">
      <h4 id="motion-title">Hareket takibi</h4>
      {live.map((t) => (
        <div key={t.peerId} className="motion-live">
          <div className="motion-live-head">
            <strong>{t.device} → {camName(t.cameraId)}</strong>
            <span className="muted small">
              {t.source === 'xr' ? 'AR 6DoF' : 'jiroskop'} · {t.count} poz{t.rec ? ` · ● kayıt ${t.rec.samples.length}` : ''}
            </span>
          </div>
          <div className="btns">
            <button type="button" className={t.rec ? 'danger mini' : 'mini'} onClick={() => useTracking.getState().setRecording(t.peerId, !t.rec)}>
              {t.rec ? '■ Logu bitir' : '● Log kaydet'}
            </button>
            <button type="button" className="mini" onClick={() => useTracking.getState().recalibrate(t.peerId)} title="Telefonun şu anki duruşu = kameranın şu anki açısı">⟲ Sıfırla</button>
            <button type="button" className="mini" onClick={() => useTracking.getState().commit(t.peerId)} disabled={!t.pose} title="Takip edilen pozu kameranın kendi konumu yap (geri alınabilir)">Pozu kameraya yaz</button>
            <button type="button" className="mini ghost" onClick={() => useTracking.getState().stop(t.peerId)}>Durdur</button>
          </div>
        </div>
      ))}
      {!live.length && (
        <p className="muted small">
          Telefonu QR ile bağla, telefonda kamerayı seçip “Jiroskop” ya da “AR 6DoF”a bas: sahnedeki kamera telefonla birlikte döner (AR’da konumuyla birlikte hareket eder).{' '}
          <button type="button" className="mini" onClick={() => useUi.getState().setPhoneOpen(true)}>📱 QR aç</button>
        </p>
      )}

      <h4>Hareket logları</h4>
      <ul className="motion-logs">
        {logs.map((l) => (
          <li key={l.id} className="motion-log">
            <div className="motion-log-name">
              <span>{l.name}</span>
              <span className="muted small">
                {camName(l.cameraId)} · {logDuration(l).toFixed(1)} sn · {l.samples.length} örnek · {l.source === 'xr' ? 'AR 6DoF' : 'jiroskop'} · {new Date(l.recordedAt).toLocaleTimeString('tr-TR')}
              </span>
            </div>
            <button type="button" className="mini" onClick={() => useStore.getState().shotFromLog(l.id)} title="Logu keyframe’li bir shot olarak timeline’ın sonuna ekle">Shot’a dönüştür</button>
            <button type="button" className="mini ghost danger" onClick={() => useStore.getState().removeMotionLog(l.id)} aria-label={`${l.name} logunu sil`}>✕</button>
          </li>
        ))}
        {!logs.length && <li className="muted small">Henüz log yok. Loglar sahneyle birlikte kaydedilir.</li>}
      </ul>
      <div className="btns">
        <button type="button" className="mini" onClick={() => void exportCmrtdz()}>⬇ .cmrtdz dışa aktar</button>
        <button type="button" className="mini" onClick={pickCmrtdzFile}>⬆ .cmrtdz içe aktar</button>
      </div>
    </section>
  );
}

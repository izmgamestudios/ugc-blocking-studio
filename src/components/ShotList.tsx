// src/components/ShotList.tsx
import { useStore } from '../store';
import type { CameraMove, ShotSize } from '../types';
import { SHOT_SIZES } from '../lib/lens';
import { CAMERA_MOVES, MOVE_DEFAULT_AMOUNT, moveUnit } from '../lib/moves';

export function ShotList() {
  const scene = useStore((s) => s.scene);
  const activeShotId = useStore((s) => s.activeShotId);
  const selectedRoomId = useStore((s) => s.selectedRoomId);
  const st = useStore.getState();
  const total = scene.shots.reduce((n, s) => n + s.duration, 0);
  const room = scene.rooms.find((r) => r.id === selectedRoomId);

  return (
    <section className="shotlist" aria-label="Shot list">
      <div className="shotlist-head">
        <strong>Shot list</strong>
        <span className="muted">
          {scene.shots.length} shot · {total.toFixed(1)} sn
        </span>
        <div className="spacer" />
        <button type="button" onClick={() => st.addShot()}>+ Shot (seçili kamera)</button>
        <button type="button" disabled={!room} onClick={() => room && st.autoRoom(room.id)} title="Planda bir oda seç">
          Oto shot: {room ? room.code : 'oda seç'}
        </button>
        <button type="button" className="primary" disabled={!scene.shots.length} onClick={() => st.setStoryboardOpen(true)}>
          Storyboard / Eskiz
        </button>
      </div>
      <div className="shotlist-body">
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Başlık</th>
              <th>Kamera</th>
              <th>Kadraj</th>
              <th>Hareket</th>
              <th>Miktar</th>
              <th>Süre</th>
              <th>Not</th>
              <th aria-label="İşlemler" />
            </tr>
          </thead>
          <tbody>
            {scene.shots.map((s, i) => {
              const cam = scene.cameras.find((c) => c.id === s.cameraId);
              const active = s.id === activeShotId;
              return (
                <tr key={s.id} className={active ? 'active' : ''} onClick={() => !active && st.setActiveShot(s.id)}>
                  <td className="num-cell">{i + 1}</td>
                  <td>
                    <input value={s.title} maxLength={120} onFocus={() => st.checkpoint()} onChange={(e) => st.updateShot(s.id, { title: e.target.value })} />
                  </td>
                  <td>
                    <select value={s.cameraId} onChange={(e) => { st.checkpoint(); st.updateShot(s.id, { cameraId: e.target.value }); }}>
                      {scene.cameras.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} · {c.focalMm}mm
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <select
                      value={s.size}
                      onChange={(e) => {
                        st.checkpoint();
                        st.updateShot(s.id, { size: e.target.value as ShotSize });
                      }}
                    >
                      {SHOT_SIZES.map((z) => (
                        <option key={z} value={z}>{z}</option>
                      ))}
                    </select>
                    {cam && (
                      <button type="button" className="mini" title="Kamerayı bu kadraja göre ileri/geri al" onClick={(e) => { e.stopPropagation(); st.frameCamera(cam.id, s.size); }}>
                        ⤢
                      </button>
                    )}
                  </td>
                  <td>
                    {s.keyframes?.length ? (
                      <span className="kf-badge" title="Keyframe'li shot — Timeline'dan düzenle">◆ {s.keyframes.length} keyframe</span>
                    ) : (
                    <select
                      value={s.move}
                      onChange={(e) => {
                        const move = e.target.value as CameraMove;
                        st.checkpoint();
                        st.updateShot(s.id, { move, amount: MOVE_DEFAULT_AMOUNT[move] });
                      }}
                    >
                      {CAMERA_MOVES.map((m) => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                    )}
                  </td>
                  <td>
                    <input
                      type="number"
                      className="short"
                      value={s.amount}
                      step={s.move.startsWith('pan') || s.move.startsWith('orbit') ? 5 : 0.1}
                      disabled={s.move === 'static' || !!s.keyframes?.length}
                      onFocus={() => st.checkpoint()}
                      onChange={(e) => {
                        const v = parseFloat(e.target.value);
                        if (Number.isFinite(v)) st.updateShot(s.id, { amount: v });
                      }}
                    />
                    <span className="muted"> {moveUnit(s.move)}</span>
                  </td>
                  <td>
                    <input
                      type="number"
                      className="short"
                      value={s.duration}
                      min={0.5}
                      max={60}
                      step={0.5}
                      onFocus={() => st.checkpoint()}
                      onChange={(e) => {
                        const v = parseFloat(e.target.value);
                        if (Number.isFinite(v)) st.updateShot(s.id, { duration: Math.min(60, Math.max(0.5, v)) });
                      }}
                    />
                    <span className="muted"> s</span>
                  </td>
                  <td>
                    <input value={s.notes} maxLength={240} onFocus={() => st.checkpoint()} onChange={(e) => st.updateShot(s.id, { notes: e.target.value })} />
                  </td>
                  <td className="actions">
                    <button type="button" className="mini" title="Önizle" onClick={(e) => { e.stopPropagation(); st.play(s.id); }}>▶</button>
                    <button type="button" className="mini" title="Yukarı" onClick={(e) => { e.stopPropagation(); st.moveShot(s.id, -1); }}>▲</button>
                    <button type="button" className="mini" title="Aşağı" onClick={(e) => { e.stopPropagation(); st.moveShot(s.id, 1); }}>▼</button>
                    <button type="button" className="mini danger" title="Sil" onClick={(e) => { e.stopPropagation(); st.removeShot(s.id); }}>✕</button>
                  </td>
                </tr>
              );
            })}
            {!scene.shots.length && (
              <tr>
                <td colSpan={9} className="muted">Henüz shot yok. Bir kamera seçip “+ Shot” ya da bir oda seçip “Oto shot”.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

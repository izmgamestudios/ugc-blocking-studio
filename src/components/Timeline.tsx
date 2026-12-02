// src/components/Timeline.tsx
// Single-track edit timeline: clips = shots. Playhead scrub, trim handles, split, merge, keyframes.
import { useRef, useState } from 'react';
import { useStore } from '../store';
import type { Shot } from '../types';
import { useMedia } from '../media/store';
import { isLive } from '../media/sync';
import { useUi } from '../ui';
import { hasKeys, shortTitle, shotStart, sortKeys, totalDuration, trimShot } from '../lib/shots';
import { CLIP_COLORS } from '../lib/theme';


const fmt = (t: number) => {
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(1).padStart(4, '0')}`;
};

type Drag = { kind: 'scrub' } | { kind: 'trim'; shot: Shot; side: 'start' | 'end'; x0: number };

export function Timeline() {
  const scene = useStore((s) => s.scene);
  const playhead = useStore((s) => s.playhead);
  const playing = useStore((s) => s.playing);
  const activeShotId = useStore((s) => s.activeShotId);
  const st = useStore.getState();
  const [pps, setPps] = useState(60); // pixels per second
  const trackRef = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);

  const total = totalDuration(scene.shots);
  const active = scene.shots.find((s) => s.id === activeShotId);
  const width = Math.max(total * pps + 120, 400);

  const timeAt = (clientX: number) => {
    const el = trackRef.current;
    if (!el) return 0;
    const r = el.getBoundingClientRect();
    return (clientX - r.left + el.scrollLeft) / pps;
  };

  const onDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    st.stop();
    drag.current = { kind: 'scrub' };
    st.setPlayhead(timeAt(e.clientX));
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    if (d.kind === 'scrub') st.setPlayhead(timeAt(e.clientX));
    else {
      const dx = (e.clientX - d.x0) / pps;
      const nd = d.side === 'end' ? d.shot.duration + dx : d.shot.duration - dx;
      st.replaceShot(trimShot(d.shot, d.side, nd));
    }
  };
  const onUp = () => {
    drag.current = null;
  };

  const startTrim = (e: React.PointerEvent, shot: Shot, side: 'start' | 'end') => {
    e.stopPropagation();
    if (e.button !== 0) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    st.checkpoint();
    st.stop();
    drag.current = { kind: 'trim', shot, side, x0: e.clientX };
  };

  const ticks: number[] = [];
  const step = pps >= 50 ? 1 : pps >= 20 ? 2 : 5;
  for (let t = 0; t <= total + step; t += step) ticks.push(t);

  return (
    <div className="timeline">
      <div className="tl-toolbar">
        <button type="button" onClick={() => st.setPlayhead(0)} title="Başa">⏮</button>
        <button type="button" className="primary" disabled={!scene.shots.length} onClick={() => (playing ? st.stop() : st.playSequence())} title="Boşluk">
          {playing ? '❚❚ Durdur' : '▶ Oynat'}
        </button>
        <span className="tl-time">
          {fmt(playhead)} / {fmt(total)}
        </span>
        <span className="sep" />
        <button type="button" disabled={!scene.shots.length} onClick={st.splitAtPlayhead} title="B — playhead'de klibi ikiye böl">
          ✂ Böl
        </button>
        <button type="button" disabled={!active} onClick={() => active && st.mergeWithNext(active.id)} title="Aktif klibi sağındakiyle birleştir (aynı kamera)">
          ⊕ Birleştir
        </button>
        <button type="button" disabled={!active} onClick={() => active && st.removeShot(active.id)} title="Klibi sil (ripple)">
          ✕ Sil
        </button>
        <span className="sep" />
        <button type="button" disabled={!scene.shots.length} onClick={st.addKeyframe} title="K — kameranın şu anki konumunu playhead'e keyframe olarak yaz">
          ◆ Keyframe
        </button>
        {active && hasKeys(active) && (
          <button type="button" onClick={() => st.clearKeyframes(active.id)} title="Keyframe'leri temizle, preset harekete dön">
            ◇ Temizle
          </button>
        )}
        <div className="spacer" />
        <label className="tl-zoom">
          <span className="muted">Zoom</span>
          <input type="range" min={12} max={160} value={pps} onChange={(e) => setPps(Number(e.target.value))} aria-label="Timeline zoom" />
        </label>
      </div>

      <div className="tl-scroll" ref={trackRef} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp}>
        <div className="tl-inner" style={{ width }}>
          <div className="tl-ruler">
            {ticks.map((t) => (
              <div key={t} className="tl-tick" style={{ left: t * pps }}>
                <span>{t}s</span>
              </div>
            ))}
          </div>
          <div className="tl-track">
            {scene.shots.map((s, i) => {
              const start = shotStart(scene.shots, s.id);
              const cam = scene.cameras.find((c) => c.id === s.cameraId);
              // Lanes cycle by shot number (design system: clip-1…clip-8), so neighbouring shots always differ.
              const color = CLIP_COLORS[i % CLIP_COLORS.length];
              const isActive = s.id === activeShotId;
              return (
                <div
                  key={s.id}
                  className={`tl-clip ${isActive ? 'active' : ''}`}
                  style={{ left: start * pps, width: Math.max(4, s.duration * pps - 2), background: color }}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    if (e.button !== 0) return;
                    st.stop();
                    st.setActiveShot(s.id);
                  }}
                  onDoubleClick={() => st.setPlayhead(start)}
                  title={`${i + 1}. ${s.title} · ${cam?.name ?? '?'} · ${s.duration}s`}
                >
                  <div className="tl-handle left" onPointerDown={(e) => startTrim(e, s, 'start')} onPointerMove={onMove} onPointerUp={onUp} aria-label="Baştan kırp" />
                  <div className="tl-label">
                    <div className="tl-title">
                      <b>{i + 1}</b> {shortTitle(s.title)}
                    </div>
                    <div className="tl-sub">
                      {cam?.name ?? '?'} · {s.size} · {hasKeys(s) ? `${s.keyframes?.length}◆` : s.move}
                    </div>
                  </div>
                  {s.keyframes &&
                    sortKeys(s.keyframes).map((k, ki) => (
                      <button
                        key={ki}
                        type="button"
                        className="tl-key"
                        style={{ left: k.t * pps - 6 }}
                        title={`Keyframe ${ki + 1} @ ${k.t.toFixed(2)}s — tıkla: kamerayı bu kareye al · Shift+tık: sil`}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (e.shiftKey) st.removeKeyframe(s.id, ki);
                          else st.goToKeyframe(s.id, ki);
                        }}
                      >
                        ◆
                      </button>
                    ))}
                  <div className="tl-handle right" onPointerDown={(e) => startTrim(e, s, 'end')} onPointerMove={onMove} onPointerUp={onUp} aria-label="Sondan kırp" />
                </div>
              );
            })}
            {!scene.shots.length && <div className="muted tl-empty">Timeline boş — kamera seçip “+ Shot” ya da bir oda için “Oto shot”.</div>}
          </div>
          <MediaTracks pps={pps} width={width} />
          <div className="tl-playhead" style={{ left: playhead * pps }} />
        </div>
      </div>
      <div className="muted small tl-help">
        Klip kenarlarını sürükle: kırp/uzat · Boşluk: oynat · B: böl · K: keyframe (kamerayı 2D/3D'de taşı → playhead'i kaydır → K) · ◆ tık: kareye git, Shift+tık: sil
      </div>
    </div>
  );
}

/** One row per media layer (front layer on top): drag a file clip to move its start; click selects it. */
function MediaTracks({ pps, width }: { pps: number; width: number }) {
  const layers = useMedia((s) => s.layers);
  const selected = useMedia((s) => s.selectedLayerId);
  const cameras = useStore((s) => s.scene.cameras);
  const drag = useRef<{ id: string; x0: number; start0: number } | null>(null);
  if (!layers.length) return null;
  const pick = (id: string) => {
    useMedia.getState().select(id);
    useUi.getState().setSideTab('media');
  };
  return (
    <div className="tl-media" aria-label="Medya katmanları">
      {[...layers].reverse().map((l) => {
        const live = isLive(l);
        const cam = cameras.find((c) => c.id === l.cameraId)?.name;
        return (
          <div key={l.id} className="tl-media-row">
            <div
              className={`tl-media-clip ${live ? 'live' : ''} ${l.id === selected ? 'active' : ''} ${l.visible ? '' : 'off'}`}
              style={live ? { left: 0, width } : { left: l.start * pps, width: Math.max(6, l.duration * pps) }}
              title={`${l.name}${cam ? ` · ${cam}` : ''}`}
              onPointerDown={(e) => {
                e.stopPropagation();
                pick(l.id);
                if (live || e.button !== 0) return;
                drag.current = { id: l.id, x0: e.clientX, start0: l.start };
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                const d = drag.current;
                if (!d) return;
                const start = Math.max(0, Math.round((d.start0 + (e.clientX - d.x0) / pps) * 20) / 20);
                useMedia.getState().update(d.id, { start });
              }}
              onPointerUp={() => (drag.current = null)}
            >
              <span className="tl-title">{live ? '● CANLI · ' : ''}{l.name}</span>
              <span className="tl-sub">
                {cam ?? 'tüm kameralar'}
                {l.key.mode === 'chroma' ? ' · green' : l.key.mode === 'segment' ? ' · AI arka plan' : ''}
                {l.mask.shape !== 'none' ? ' · maske' : ''}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

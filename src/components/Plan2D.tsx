// src/components/Plan2D.tsx
// Top-down 2D editor (x → right, z → down). Drag props / cameras / lights / aim targets; wheel zoom, drag to pan.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useUi } from '../ui';
import { posedCameras } from '../lib/view';
import { trackedPoses, useTracking } from '../motion/tracking';
import { useStore } from '../store';
import type { CameraEntity, LightEntity, PropEntity, Vec3 } from '../types';
import { roundTo, toDeg } from '../lib/math';
import { hFovRad } from '../lib/lens';
import { kelvinToHex } from '../lib/kelvin';
import { evalShot, sortKeys } from '../lib/shots';
import { inRoom, sceneBounds } from '../lib/scene';
import { PRESET_MAP } from '../lib/library';
import { isEditable, isVisible, layerState, ROOMS_LAYER } from '../lib/layers';
import { ACCENT } from '../lib/theme';

export const PRESET_DND_TYPE = 'application/x-ugc-preset';
type Corner = 'nw' | 'ne' | 'sw' | 'se';

type VB = [number, number, number, number];
type Part = 'body' | 'target';

type Drag =
  | { kind: 'pan'; sx: number; sy: number; vb: VB; moved: boolean; roomId: string | null }
  | { kind: 'draw'; start: [number, number] }
  | { kind: 'room-move'; id: string; start: [number, number]; applied: [number, number]; ids: string[]; moved: boolean }
  | { kind: 'room-resize'; id: string; corner: Corner; orig: [number, number, number, number] }
  | { kind: 'entity'; id: string; etype: 'prop' | 'camera' | 'light'; part: Part; off: [number, number]; both: boolean };

const SEL = ACCENT;

export function Plan2D() {
  const scene = useStore((s) => s.scene);
  const selectedId = useStore((s) => s.selectedId);
  const selectedRoomId = useStore((s) => s.selectedRoomId);
  const activeShotId = useStore((s) => s.activeShotId);
  const tool = useStore((s) => s.tool);
  const playhead = useStore((s) => s.playhead);
  const follow = useStore((s) => s.follow);
  const playing = useStore((s) => !!s.playing);
  const tracks = useTracking((s) => s.tracks);
  const drawnCameras = posedCameras(scene, playhead, playing || follow === 'shot', trackedPoses(tracks));
  const [draft, setDraft] = useState<[number, number, number, number] | null>(null);
  const roomsLayer = layerState(scene, ROOMS_LAYER);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<Drag | null>(null);

  const fit = (): VB => {
    const [x, z, w, d] = sceneBounds(scene);
    return [x - 0.8, z - 0.8, w + 1.6, d + 1.6];
  };
  const [vb, setVb] = useState<VB>(fit);
  const fitSignal = useUi((s) => s.fitPlanSignal);
  useEffect(() => {
    if (fitSignal) setVb(fit());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fit reads the latest scene on each signal
  }, [fitSignal]);

  // Wheel zoom around cursor (native listener: React's onWheel is passive).
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const m = svg.getScreenCTM();
      if (!m) return;
      const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
      const f = Math.pow(1.0015, e.deltaY);
      setVb(([x, y, w, h]) => {
        const nw = Math.min(200, Math.max(1.5, w * f));
        const k = nw / w;
        return [pt.x - (pt.x - x) * k, pt.y - (pt.y - y) * k, nw, h * k];
      });
    };
    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  }, []);

  const toWorld = (e: { clientX: number; clientY: number }): [number, number] => {
    const svg = svgRef.current;
    const m = svg?.getScreenCTM();
    if (!svg || !m) return [0, 0];
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return [p.x, p.y];
  };

  /** Editing a camera edits the camera object: leave Shot follow so the drawn pose is the edited one. */
  const startCameraDrag = (e: React.PointerEvent, id: string, part: 'body' | 'target') => {
    const st = useStore.getState();
    const cam = st.scene.cameras.find((c) => c.id === id);
    if (!cam) return;
    if (st.playing) st.stop();
    if (st.follow === 'shot') st.setFollow('camera');
    startEntity(e, id, 'camera', part, part === 'body' ? cam.position : cam.target);
  };

  const startEntity = (e: React.PointerEvent, id: string, etype: 'prop' | 'camera' | 'light', part: Part, at: Vec3) => {
    if (useStore.getState().tool === 'room') return; // let the room tool receive the press
    e.stopPropagation();
    if (e.button !== 0) return;
    const st = useStore.getState();
    const ent =
      etype === 'prop'
        ? st.scene.props.find((p) => p.id === id)
        : etype === 'camera'
          ? st.scene.cameras.find((c) => c.id === id)
          : st.scene.lights.find((l) => l.id === id);
    if (!ent || !isEditable(st.scene, ent)) return;
    st.select(id);
    st.checkpoint();
    svgRef.current?.setPointerCapture(e.pointerId);
    const [wx, wz] = toWorld(e);
    drag.current = { kind: 'entity', id, etype, part, off: [wx - at[0], wz - at[2]], both: e.altKey };
  };

  const snapPt = (p: [number, number], free = false): [number, number] => {
    const sn = free ? 0 : useStore.getState().scene.settings.snap || 0.05;
    return [roundTo(p[0], sn), roundTo(p[1], sn)];
  };

  const onDown = (e: React.PointerEvent, roomId: string | null = null) => {
    if (e.button !== 0 && e.button !== 1) return;
    svgRef.current?.setPointerCapture(e.pointerId);
    const st = useStore.getState();
    if (st.tool === 'room' && e.button === 0) {
      const p = snapPt(toWorld(e), e.shiftKey);
      drag.current = { kind: 'draw', start: p };
      setDraft([p[0], p[1], 0, 0]);
      return;
    }
    const lockedRooms = layerState(st.scene, ROOMS_LAYER).locked;
    if (e.button === 0 && roomId && roomId === st.selectedRoomId && !lockedRooms) {
      const r = st.scene.rooms.find((x) => x.id === roomId);
      if (r) {
        const inside = <T extends { id: string; position: Vec3 }>(arr: T[]) => arr.filter((x) => inRoom(r, x.position)).map((x) => x.id);
        st.checkpoint();
        drag.current = {
          kind: 'room-move',
          id: roomId,
          start: toWorld(e),
          applied: [0, 0],
          ids: [...inside(st.scene.props.filter((p) => isEditable(st.scene, p))), ...inside(st.scene.cameras), ...inside(st.scene.lights)],
          moved: false,
        };
        return;
      }
    }
    drag.current = { kind: 'pan', sx: e.clientX, sy: e.clientY, vb, moved: false, roomId };
  };

  const startResize = (e: React.PointerEvent, id: string, corner: Corner, rect: [number, number, number, number]) => {
    e.stopPropagation();
    if (e.button !== 0) return;
    useStore.getState().checkpoint();
    svgRef.current?.setPointerCapture(e.pointerId);
    drag.current = { kind: 'room-resize', id, corner, orig: [...rect] };
  };

  const onDragOver = (e: React.DragEvent) => {
    if (e.dataTransfer.types.includes(PRESET_DND_TYPE)) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    }
  };
  const onDrop = (e: React.DragEvent) => {
    const id = e.dataTransfer.getData(PRESET_DND_TYPE);
    if (!id) return;
    e.preventDefault();
    useStore.getState().addPreset(id, snapPt(toWorld(e)));
  };

  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    if (d.kind === 'draw') {
      const p = snapPt(toWorld(e), e.shiftKey);
      const x = Math.min(d.start[0], p[0]);
      const z = Math.min(d.start[1], p[1]);
      setDraft([x, z, Math.abs(p[0] - d.start[0]), Math.abs(p[1] - d.start[1])]);
      return;
    }
    if (d.kind === 'room-move') {
      const w = toWorld(e);
      const sn = e.shiftKey ? 0 : useStore.getState().scene.settings.snap || 0.05;
      const tx = roundTo(w[0] - d.start[0], sn);
      const tz = roundTo(w[1] - d.start[1], sn);
      const dx = tx - d.applied[0];
      const dz = tz - d.applied[1];
      if (dx || dz) {
        d.moved = true;
        d.applied = [tx, tz];
        useStore.getState().moveRoomBy(d.id, dx, dz, d.ids);
      }
      return;
    }
    if (d.kind === 'room-resize') {
      const [px, pz] = snapPt(toWorld(e), e.shiftKey);
      const [x, z, w, dd] = d.orig;
      let x1 = x;
      let z1 = z;
      let x2 = x + w;
      let z2 = z + dd;
      if (d.corner.includes('w')) x1 = Math.min(px, x2 - 0.5);
      else x2 = Math.max(px, x1 + 0.5);
      if (d.corner.includes('n')) z1 = Math.min(pz, z2 - 0.5);
      else z2 = Math.max(pz, z1 + 0.5);
      useStore.getState().updateRoom(d.id, { rect: [x1, z1, x2 - x1, z2 - z1] });
      return;
    }
    if (d.kind === 'pan') {
      const svg = svgRef.current;
      if (!svg) return;
      const k = Math.max(d.vb[2] / svg.clientWidth, d.vb[3] / svg.clientHeight);
      const dx = (e.clientX - d.sx) * k;
      const dy = (e.clientY - d.sy) * k;
      if (Math.abs(e.clientX - d.sx) + Math.abs(e.clientY - d.sy) > 3) d.moved = true;
      setVb([d.vb[0] - dx, d.vb[1] - dy, d.vb[2], d.vb[3]]);
      return;
    }
    const st = useStore.getState();
    const snap = e.shiftKey ? 0 : st.scene.settings.snap;
    const [wx, wz] = toWorld(e);
    const nx = roundTo(wx - d.off[0], snap);
    const nz = roundTo(wz - d.off[1], snap);
    if (d.etype === 'prop') {
      const p = st.scene.props.find((x) => x.id === d.id);
      if (p) st.updateProp(d.id, { position: [nx, p.position[1], nz] });
    } else if (d.etype === 'camera') {
      const c = st.scene.cameras.find((x) => x.id === d.id);
      if (!c) return;
      if (d.part === 'target') st.updateCamera(d.id, { target: [nx, c.target[1], nz] });
      else {
        const dx = nx - c.position[0];
        const dz = nz - c.position[2];
        st.updateCamera(d.id, {
          position: [nx, c.position[1], nz],
          ...(d.both ? { target: [c.target[0] + dx, c.target[1], c.target[2] + dz] as Vec3 } : {}),
        });
      }
    } else {
      const l = st.scene.lights.find((x) => x.id === d.id);
      if (!l) return;
      if (d.part === 'target') st.updateLight(d.id, { target: [nx, l.target[1], nz] });
      else st.updateLight(d.id, { position: [nx, l.position[1], nz] });
    }
  };

  const onUp = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    svgRef.current?.releasePointerCapture(e.pointerId);
    const st = useStore.getState();
    if (d?.kind === 'draw') {
      const r = draft;
      setDraft(null);
      if (r && r[2] >= 0.5 && r[3] >= 0.5) st.addRoomRect(r);
      else st.notify('Oda en az 0,5 × 0,5 m olmalı — sürükleyerek çiz.');
      return;
    }
    if (d?.kind === 'room-move' && !d.moved) {
      st.select(null);
      return;
    }
    if (d?.kind === 'pan' && !d.moved) {
      st.select(null);
      st.selectRoom(d.roomId);
    }
  };

  const activeShot = scene.shots.find((s) => s.id === activeShotId);
  const shotNumbers = useMemo(() => {
    const m = new Map<string, number[]>();
    scene.shots.forEach((s, i) => m.set(s.cameraId, [...(m.get(s.cameraId) ?? []), i + 1]));
    return m;
  }, [scene.shots]);

  const px = vb[2] / 900; // ≈ one screen pixel in world units
  const font = Math.max(0.12, px * 12);

  return (
    <div className="plan-wrap">
      <svg
        ref={svgRef}
        className="plan"
        viewBox={vb.join(' ')}
        onPointerDown={(e) => onDown(e)}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onDragOver={onDragOver}
        onDrop={onDrop}
        style={{ cursor: tool === 'room' ? 'crosshair' : undefined }}
        role="application"
        aria-label="2D kat planı editörü"
      >
        <defs>
          <pattern id="grid-1m" width="1" height="1" patternUnits="userSpaceOnUse">
            <path d="M1 0H0V1" fill="none" stroke="#33363b" strokeWidth={1} vectorEffect="non-scaling-stroke" />
          </pattern>
        </defs>
        <rect x={vb[0] - 50} y={vb[1] - 50} width={vb[2] + 100} height={vb[3] + 100} fill="url(#grid-1m)" />

        {roomsLayer.visible && scene.rooms.map((r) => {
          const [x, z, w, d] = r.rect;
          const sel = r.id === selectedRoomId;
          const wall = (h: number, x1: number, y1: number, x2: number, y2: number, k: string) =>
            h > 0 ? (
              <line
                key={k}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={sel ? SEL : '#c7cbd1'}
                strokeWidth={h < 1.5 ? 2 : 4}
                strokeDasharray={h < 1.5 ? '6 4' : undefined}
                vectorEffect="non-scaling-stroke"
              />
            ) : null;
          return (
            <g key={r.id} onPointerDown={(e) => { e.stopPropagation(); onDown(e, r.id); }}>
              <rect x={x} y={z} width={w} height={d} fill={r.isSet ? '#2c2f34' : '#24262a'} stroke={sel ? SEL : '#454950'} strokeWidth={1} vectorEffect="non-scaling-stroke" />
              {wall(r.walls.n, x, z, x + w, z, 'n')}
              {wall(r.walls.s, x, z + d, x + w, z + d, 's')}
              {wall(r.walls.w, x, z, x, z + d, 'w')}
              {wall(r.walls.e, x + w, z, x + w, z + d, 'e')}
              <text x={x + 0.12} y={z + font * 1.4} fontSize={font} fill={sel ? SEL : '#8b9098'} className="noselect">
                {r.code} · {r.name}
              </text>
              {sel && (
                <text x={x + w - 0.12} y={z + d - font * 0.6} fontSize={font * 0.9} fill={SEL} textAnchor="end" className="noselect">
                  {w.toFixed(2)} × {d.toFixed(2)} m · {(w * d).toFixed(1)} m²
                </text>
              )}
              {sel && !roomsLayer.locked &&
                (
                  [
                    ['nw', x, z],
                    ['ne', x + w, z],
                    ['sw', x, z + d],
                    ['se', x + w, z + d],
                  ] as [Corner, number, number][]
                ).map(([c, cx, cz]) => (
                  <rect
                    key={c}
                    x={cx - px * 6}
                    y={cz - px * 6}
                    width={px * 12}
                    height={px * 12}
                    fill={SEL}
                    stroke="#1d1f23"
                    strokeWidth={1}
                    vectorEffect="non-scaling-stroke"
                    style={{ cursor: c === 'nw' || c === 'se' ? 'nwse-resize' : 'nesw-resize' }}
                    onPointerDown={(e) => startResize(e, r.id, c, r.rect)}
                  />
                ))}
            </g>
          );
        })}

        {scene.props.filter((p) => isVisible(scene, p)).map((p) => (
          <PropShape key={p.id} p={p} selected={p.id === selectedId} onDown={(e) => startEntity(e, p.id, 'prop', 'body', p.position)} />
        ))}

        {activeShot && (() => {
          const c = scene.cameras.find((x) => x.id === activeShot.cameraId);
          if (!c) return null;
          const keyed = !!activeShot.keyframes?.length;
          if (!keyed && activeShot.move === 'static') return null;
          const n = 24;
          const pts = Array.from({ length: n + 1 }, (_, i) => evalShot(activeShot, c, (activeShot.duration * i) / n).position);
          return (
            <g pointerEvents="none">
              <polyline
                points={pts.map((p) => `${p[0]},${p[2]}`).join(' ')}
                fill="none"
                stroke="#ffd166"
                strokeWidth={2}
                strokeDasharray="4 3"
                vectorEffect="non-scaling-stroke"
              />
              {keyed &&
                sortKeys(activeShot.keyframes ?? []).map((k, i) => (
                  <rect
                    key={i}
                    x={k.position[0] - px * 5}
                    y={k.position[2] - px * 5}
                    width={px * 10}
                    height={px * 10}
                    transform={`rotate(45 ${k.position[0]} ${k.position[2]})`}
                    fill="#ffd166"
                    stroke="#1d1f23"
                    strokeWidth={1}
                    vectorEffect="non-scaling-stroke"
                  />
                ))}
            </g>
          );
        })()}

        {scene.lights.filter((l) => isVisible(scene, l)).map((l) => (
          <LightShape
            key={l.id}
            l={l}
            r={px * 7}
            font={font}
            selected={l.id === selectedId}
            onBody={(e) => startEntity(e, l.id, 'light', 'body', l.position)}
            onTarget={(e) => startEntity(e, l.id, 'light', 'target', l.target)}
          />
        ))}

        {drawnCameras.filter((c) => isVisible(scene, c)).map((c) => (
          <CameraShape
            key={c.id}
            c={c}
            r={px * 9}
            font={font}
            numbers={shotNumbers.get(c.id)}
            selected={c.id === selectedId}
            active={activeShot?.cameraId === c.id}
            onBody={(e) => startCameraDrag(e, c.id, 'body')}
            onTarget={(e) => startCameraDrag(e, c.id, 'target')}
          />
        ))}
        {draft && (
          <g pointerEvents="none">
            <rect x={draft[0]} y={draft[1]} width={draft[2]} height={draft[3]} fill={SEL} fillOpacity={0.12} stroke={SEL} strokeWidth={2} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" />
            <text x={draft[0] + draft[2] / 2} y={draft[1] + draft[3] / 2} fontSize={font * 1.1} fill={SEL} textAnchor="middle" className="noselect">
              {draft[2].toFixed(2)} × {draft[3].toFixed(2)} m
            </text>
          </g>
        )}
      </svg>
      <div className="plan-hud">
        <button type="button" onClick={() => setVb(fit())} title="Home">Sığdır</button>
        <button type="button" className={tool === 'room' ? 'on' : ''} onClick={() => useStore.getState().setTool(tool === 'room' ? 'select' : 'room')}>
          {tool === 'room' ? 'Oda çiziliyor… (iptal)' : '▭ Oda çiz'}
        </button>
        <span className="muted">
          {tool === 'room'
            ? 'Planda sürükleyerek oda çiz · Shift: snap yok'
            : 'Seçili odayı sürükle: içeriğiyle taşı · Köşeler: boyut · Kütüphaneden sürükle-bırak · Tekerlek: zoom'}
        </span>
      </div>
    </div>
  );
}

function PropShape({ p, selected, onDown }: { p: PropEntity; selected: boolean; onDown: (e: React.PointerEvent) => void }) {
  const [x, , z] = p.position;
  const [w, , d] = p.size;
  const fill = selected ? SEL : p.hero ? '#7d8f78' : p.kind === 'wall' ? '#8b9098' : '#5e636b';
  const common = {
    fill,
    fillOpacity: p.size[1] < 0.1 ? 0.35 : 0.9,
    stroke: selected ? '#fff' : '#9aa0a6',
    strokeWidth: 1,
    vectorEffect: 'non-scaling-stroke' as const,
    onPointerDown: onDown,
    style: { cursor: p.locked ? 'not-allowed' : 'move' },
  };
  const pr = p.kind === 'preset' && p.preset ? PRESET_MAP[p.preset] : undefined;
  if (pr) {
    const sorted = [...pr.parts].sort((a, b) => a.pos[1] + a.size[1] / 2 - (b.pos[1] + b.size[1] / 2));
    return (
      <g transform={`translate(${x} ${z}) rotate(${-toDeg(p.rotationY)})`} onPointerDown={onDown} style={common.style}>
        <rect x={-w / 2} y={-d / 2} width={w} height={d} fill="transparent" stroke={selected ? '#fff' : 'none'} strokeDasharray="3 2" strokeWidth={1} vectorEffect="non-scaling-stroke" />
        {sorted.map((part, i) => {
          const pw = part.size[0] * w;
          const pd = part.size[2] * d;
          const cx = part.pos[0] * w;
          const cz = part.pos[2] * d;
          const shade = part.tone === 'dark' ? '#4b5057' : part.tone === 'light' ? '#878c93' : part.tone === 'accent' ? '#7d8f78' : '#646970';
          const f = selected ? SEL : p.hero && i === sorted.length - 1 ? '#7d8f78' : shade;
          const round = part.shape !== 'box' && (part.axis ?? 'y') === 'y';
          return round ? (
            <ellipse key={i} cx={cx} cy={cz} rx={pw / 2} ry={pd / 2} fill={f} fillOpacity={0.92} stroke="#a3a9b0" strokeWidth={0.75} vectorEffect="non-scaling-stroke" />
          ) : (
            <rect key={i} x={cx - pw / 2} y={cz - pd / 2} width={pw} height={pd} fill={f} fillOpacity={0.92} stroke="#a3a9b0" strokeWidth={0.75} vectorEffect="non-scaling-stroke" />
          );
        })}
        <title>{p.name}</title>
      </g>
    );
  }
  return (
    <g transform={`translate(${x} ${z}) rotate(${-toDeg(p.rotationY)})`}>
      {p.kind === 'cylinder' || p.kind === 'person' ? (
        <ellipse rx={w / 2} ry={d / 2} {...common} />
      ) : (
        <rect x={-w / 2} y={-d / 2} width={w} height={d} {...common} />
      )}
      {p.kind === 'person' && <line x1={0} y1={0} x2={0} y2={d / 2 + 0.12} stroke="#fff" strokeWidth={2} vectorEffect="non-scaling-stroke" />}
      <title>{p.name}</title>
    </g>
  );
}

function CameraShape({
  c,
  r,
  font,
  numbers,
  selected,
  active,
  onBody,
  onTarget,
}: {
  c: CameraEntity;
  r: number;
  font: number;
  numbers?: number[];
  selected: boolean;
  active: boolean;
  onBody: (e: React.PointerEvent) => void;
  onTarget: (e: React.PointerEvent) => void;
}) {
  const [x, , z] = c.position;
  const a = Math.atan2(c.target[2] - z, c.target[0] - x);
  const half = hFovRad(c.focalMm, c.aspect) / 2;
  const L = Math.min(5, Math.max(1.2, Math.hypot(c.target[0] - x, c.target[2] - z)));
  const color = selected ? SEL : active ? '#ffd166' : '#e3e5e8';
  const wedge = `${x},${z} ${x + L * Math.cos(a - half)},${z + L * Math.sin(a - half)} ${x + L * Math.cos(a + half)},${z + L * Math.sin(a + half)}`;
  return (
    <g>
      <polygon points={wedge} fill={color} fillOpacity={selected || active ? 0.16 : 0.07} stroke={color} strokeOpacity={0.6} strokeWidth={1} vectorEffect="non-scaling-stroke" pointerEvents="none" />
      <line x1={x} y1={z} x2={c.target[0]} y2={c.target[2]} stroke={color} strokeDasharray="3 3" strokeWidth={1} vectorEffect="non-scaling-stroke" pointerEvents="none" />
      <g transform={`translate(${x} ${z}) rotate(${toDeg(a)})`} onPointerDown={onBody} style={{ cursor: 'move' }}>
        <rect x={-r * 1.3} y={-r * 0.9} width={r * 2} height={r * 1.8} rx={r * 0.25} fill="#1d1f23" stroke={color} strokeWidth={2} vectorEffect="non-scaling-stroke" />
        <polygon points={`${r * 0.7},${-r * 0.6} ${r * 1.5},${-r} ${r * 1.5},${r} ${r * 0.7},${r * 0.6}`} fill={color} />
      </g>
      <rect
        x={c.target[0] - r * 0.6}
        y={c.target[2] - r * 0.6}
        width={r * 1.2}
        height={r * 1.2}
        transform={`rotate(45 ${c.target[0]} ${c.target[2]})`}
        fill={color}
        onPointerDown={onTarget}
        style={{ cursor: 'crosshair' }}
      >
        <title>{c.name} hedef</title>
      </rect>
      <text x={x + r * 1.6} y={z - r * 1.2} fontSize={font} fill={color} fontWeight={700} className="noselect">
        {c.name}
        {numbers?.length ? ` · #${numbers.join(',')}` : ''}
      </text>
    </g>
  );
}

function LightShape({
  l,
  r,
  font,
  selected,
  onBody,
  onTarget,
}: {
  l: LightEntity;
  r: number;
  font: number;
  selected: boolean;
  onBody: (e: React.PointerEvent) => void;
  onTarget: (e: React.PointerEvent) => void;
}) {
  const color = kelvinToHex(l.kelvin);
  const [x, , z] = l.position;
  return (
    <g>
      {l.role !== 'practical' && (
        <>
          <line x1={x} y1={z} x2={l.target[0]} y2={l.target[2]} stroke={color} strokeWidth={1} strokeDasharray="2 3" vectorEffect="non-scaling-stroke" pointerEvents="none" />
          <circle cx={l.target[0]} cy={l.target[2]} r={r * 0.45} fill={color} onPointerDown={onTarget} style={{ cursor: 'crosshair' }} />
        </>
      )}
      <circle cx={x} cy={z} r={r} fill={color} stroke={selected ? SEL : '#1d1f23'} strokeWidth={selected ? 3 : 1.5} vectorEffect="non-scaling-stroke" onPointerDown={onBody} style={{ cursor: 'move' }}>
        <title>
          {l.name} · {l.kelvin}K · {l.intensity.toFixed(2)}
        </title>
      </circle>
      <text x={x} y={z + font * 0.35} fontSize={font * 0.9} textAnchor="middle" fill="#1d1f23" fontWeight={700} pointerEvents="none" className="noselect">
        {l.role[0].toUpperCase()}
      </text>
    </g>
  );
}

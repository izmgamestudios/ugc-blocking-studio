// src/components/Inspector.tsx
import { useState } from 'react';
import { useStore } from '../store';
import type { LightRole, PropKind, ShotSize } from '../types';
import { findEntity } from '../lib/scene';
import { fix, toDeg, toRad } from '../lib/math';
import { ASPECTS, FOCAL_PRESETS, SHOT_SIZES, SHOT_SIZE_LABEL, vFovDeg } from '../lib/lens';
import { kelvinToHex } from '../lib/kelvin';
import { NumField, RangeField, SelectField, TextField, Vec3Field } from './Fields';
import { PRESET_MAP } from '../lib/library';
import { getLayers, layerOf, SYSTEM_LAYERS } from '../lib/layers';

const PROP_KINDS: readonly PropKind[] = ['box', 'cylinder', 'person', 'wall'];

function LayerSelect({ id, current }: { id: string; current: string }) {
  const scene = useStore((s) => s.scene);
  const options = getLayers(scene).filter((l) => !SYSTEM_LAYERS.has(l.id));
  return (
    <label className="text">
      <span>Katman</span>
      <select value={current} onChange={(e) => useStore.getState().assignLayer(id, e.target.value)}>
        {options.map((l) => (
          <option key={l.id} value={l.id}>
            {l.name}
          </option>
        ))}
      </select>
    </label>
  );
}
const LIGHT_ROLES: readonly LightRole[] = ['key', 'fill', 'back', 'practical'];

export function Inspector() {
  const scene = useStore((s) => s.scene);
  const selectedId = useStore((s) => s.selectedId);
  const selectedRoomId = useStore((s) => s.selectedRoomId);
  const st = useStore.getState();
  const [frameSize, setFrameSize] = useState<ShotSize>('MS');
  const e = findEntity(scene, selectedId);
  const room = scene.rooms.find((r) => r.id === selectedRoomId);

  if (e?.type === 'prop') {
    return (
      <div className="inspector">
        <h3>Obje</h3>
        <TextField label="Ad" value={e.name} onChange={(v) => st.updateProp(e.id, { name: v })} />
        {e.kind === 'preset' ? (
          <div className="muted small">Kütüphane: {PRESET_MAP[e.preset ?? '']?.name ?? e.preset} · {PRESET_MAP[e.preset ?? '']?.category}</div>
        ) : (
          <SelectField label="Tip" value={e.kind} options={PROP_KINDS} onChange={(v) => st.updateProp(e.id, { kind: v })} />
        )}
        <LayerSelect id={e.id} current={layerOf(e)} />
        <Vec3Field label="Konum (m)" value={e.position} onChange={(v) => st.updateProp(e.id, { position: v })} />
        <Vec3Field label="Boyut G·Y·D (m)" value={e.size} onChange={(v) => st.updateProp(e.id, { size: [Math.max(0.01, v[0]), Math.max(0.01, v[1]), Math.max(0.01, v[2])] })} />
        <NumField label="Dönüş °" value={toDeg(e.rotationY)} step={15} onChange={(v) => st.updateProp(e.id, { rotationY: toRad(v) })} />
        <div className="checks">
          <label><input type="checkbox" checked={!!e.hero} onChange={(ev) => { st.checkpoint(); st.updateProp(e.id, { hero: ev.target.checked }); }} /> Hero (A/B hedefi)</label>
          <label><input type="checkbox" checked={!!e.detail} onChange={(ev) => { st.checkpoint(); st.updateProp(e.id, { detail: ev.target.checked }); }} /> Detay (C hedefi)</label>
          <label><input type="checkbox" checked={!!e.locked} onChange={(ev) => { st.checkpoint(); st.updateProp(e.id, { locked: ev.target.checked }); }} /> Kilitli</label>
        </div>
        <div className="btns">
          <button type="button" onClick={() => { st.checkpoint(); st.updateProp(e.id, { position: [e.position[0], e.size[1] / 2, e.position[2]] }); }}>Zemine oturt</button>
          {e.kind === 'preset' && PRESET_MAP[e.preset ?? ''] && (
            <button type="button" onClick={() => { st.checkpoint(); st.updateProp(e.id, { size: [...PRESET_MAP[e.preset ?? ''].size] }); }}>Orijinal boyut</button>
          )}
          <button type="button" onClick={st.duplicateSelected}>Çoğalt</button>
          <button type="button" className="danger" onClick={st.removeSelected}>Sil</button>
        </div>
      </div>
    );
  }

  if (e?.type === 'camera') {
    const shots = scene.shots.filter((s) => s.cameraId === e.id).length;
    return (
      <div className="inspector">
        <h3>Kamera</h3>
        <TextField label="Ad" value={e.name} onChange={(v) => st.updateCamera(e.id, { name: v })} />
        <RangeField label="Lens" value={e.focalMm} min={12} max={135} step={1} unit=" mm" onChange={(v) => st.updateCamera(e.id, { focalMm: v })} />
        <div className="chips">
          {FOCAL_PRESETS.map((f) => (
            <button key={f} type="button" className={f === e.focalMm ? 'on' : ''} onClick={() => { st.checkpoint(); st.updateCamera(e.id, { focalMm: f }); }}>
              {f}
            </button>
          ))}
        </div>
        <div className="muted small">Dikey FOV {fix(vFovDeg(e.focalMm, e.aspect), 1)}° · {shots} shot</div>
        <RangeField label="Roll (Eğik Açı)" value={e.rollDeg ?? 0} min={-45} max={45} step={1} unit="°" onChange={(v) => st.updateCamera(e.id, { rollDeg: v })} />
        {(e.rollDeg ?? 0) !== 0 && (
          <button type="button" className="mini" onClick={() => { st.checkpoint(); st.updateCamera(e.id, { rollDeg: 0 }); }}>
            Roll sıfırla
          </button>
        )}
        <SelectField label="Format" value={e.aspect} options={ASPECTS} onChange={(v) => st.updateCamera(e.id, { aspect: v })} />
        <Vec3Field label="Konum (m)" value={e.position} onChange={(v) => st.updateCamera(e.id, { position: v })} />
        <Vec3Field label="Hedef (m)" value={e.target} onChange={(v) => st.updateCamera(e.id, { target: v })} />
        <h4>Yarı otomatik</h4>
        <div className="btns">
          <button type="button" onClick={() => st.aimCamera(e.id)}>Hero'ya nişan al</button>
          <button type="button" onClick={() => st.autoLights(e.id)}>3-nokta ışık</button>
        </div>
        <div className="row">
          <SelectField label="Kadraj" value={frameSize} options={SHOT_SIZES} format={(v) => `${v} · ${SHOT_SIZE_LABEL[v]}`} onChange={setFrameSize} />
          <button type="button" onClick={() => st.frameCamera(e.id, frameSize)}>Uygula</button>
        </div>
        <div className="btns">
          <button type="button" onClick={() => st.addShot(e.id)}>+ Shot</button>
          <button type="button" onClick={st.duplicateSelected}>Çoğalt</button>
          <button type="button" className="danger" onClick={st.removeSelected}>Sil</button>
        </div>
      </div>
    );
  }

  if (e?.type === 'light') {
    return (
      <div className="inspector">
        <h3>Işık</h3>
        <TextField label="Ad" value={e.name} onChange={(v) => st.updateLight(e.id, { name: v })} />
        <SelectField label="Rol" value={e.role} options={LIGHT_ROLES} onChange={(v) => st.updateLight(e.id, { role: v })} />
        <RangeField label="Renk sıcaklığı" value={e.kelvin} min={2000} max={7500} step={100} unit="K" onChange={(v) => st.updateLight(e.id, { kelvin: v })} />
        <div className="kelvin-swatch" style={{ background: kelvinToHex(e.kelvin) }} />
        <RangeField label="Yoğunluk" value={e.intensity} min={0} max={3} step={0.05} onChange={(v) => st.updateLight(e.id, { intensity: v })} />
        <Vec3Field label="Konum (m)" value={e.position} onChange={(v) => st.updateLight(e.id, { position: v })} />
        <Vec3Field label="Hedef (m)" value={e.target} onChange={(v) => st.updateLight(e.id, { target: v })} />
        <div className="btns">
          <button type="button" onClick={st.duplicateSelected}>Çoğalt</button>
          <button type="button" className="danger" onClick={st.removeSelected}>Sil</button>
        </div>
      </div>
    );
  }

  if (room) {
    const wallSide = (k: 'n' | 's' | 'e' | 'w', label: string) => (
      <NumField label={label} value={room.walls[k]} step={0.1} min={0} max={6} onChange={(v) => st.updateRoom(room.id, { walls: { ...room.walls, [k]: v } })} />
    );
    return (
      <div className="inspector">
        <h3>Oda · {room.code}</h3>
        <TextField label="Ad" value={room.name} onChange={(v) => st.updateRoom(room.id, { name: v })} />
        <TextField label="Kod" value={room.code} onChange={(v) => st.updateRoom(room.id, { code: v.toUpperCase().slice(0, 4) })} />
        <div className="vec3-row">
          <NumField label="X" value={room.rect[0]} onChange={(v) => st.updateRoom(room.id, { rect: [v, room.rect[1], room.rect[2], room.rect[3]] })} />
          <NumField label="Z" value={room.rect[1]} onChange={(v) => st.updateRoom(room.id, { rect: [room.rect[0], v, room.rect[2], room.rect[3]] })} />
        </div>
        <div className="vec3-row">
          <NumField label="Gen." value={room.rect[2]} min={0.5} onChange={(v) => st.updateRoom(room.id, { rect: [room.rect[0], room.rect[1], v, room.rect[3]] })} />
          <NumField label="Der." value={room.rect[3]} min={0.5} onChange={(v) => st.updateRoom(room.id, { rect: [room.rect[0], room.rect[1], room.rect[2], v] })} />
        </div>
        <div className="field-label">Duvar yükseklikleri (0 = açık)</div>
        <div className="vec3-row">
          {wallSide('n', 'K')}
          {wallSide('s', 'G')}
          {wallSide('w', 'B')}
          {wallSide('e', 'D')}
        </div>
        <label className="checks"><input type="checkbox" checked={room.isSet} onChange={(ev) => { st.checkpoint(); st.updateRoom(room.id, { isSet: ev.target.checked }); }} /> Çekim seti</label>
        <h4>Yarı otomatik</h4>
        <button type="button" className="primary wide" onClick={() => st.autoRoom(room.id)}>Oto A/B/C kamera + shot + ışık</button>
        <div className="muted small">Hero objeye göre: A geniş köşe (24mm), B orta (35mm, dolly-in), C overhead detay (50mm). Tekrar çalıştırınca eski oto kameraları değiştirir.</div>
        <div className="btns">
          <button type="button" className="danger" onClick={st.removeSelected}>Odayı sil</button>
        </div>
      </div>
    );
  }

  const s = scene.settings;
  return (
    <div className="inspector">
      <h3>Sahne</h3>
      <TextField label="Ad" value={scene.name} onChange={(v) => st.rename(v)} />
      <RangeField label="House key" value={s.houseKelvin} min={2700} max={6500} step={100} unit="K" onChange={(v) => st.updateSettings({ houseKelvin: v })} />
      <RangeField label="Practical" value={s.practicalKelvin} min={2000} max={4000} step={100} unit="K" onChange={(v) => st.updateSettings({ practicalKelvin: v })} />
      <button type="button" className="wide" onClick={st.houseStandard}>Işık standardını tüm sahneye uygula</button>
      <NumField label="Duvar yüksekliği (yeni odalar)" value={s.wallHeight} step={0.1} min={2} max={5} onChange={(v) => st.updateSettings({ wallHeight: v })} />
      <NumField label="Snap (m, 0 = kapalı)" value={s.snap} step={0.05} min={0} max={1} onChange={(v) => st.updateSettings({ snap: v })} />
      <div className="muted small">
        {scene.rooms.length} oda · {scene.props.length} obje · {scene.cameras.length} kamera · {scene.lights.length} ışık · {scene.shots.length} shot
      </div>
      <div className="muted small">İpucu: planda bir odaya tıkla → “Oto A/B/C”. Kısayollar: G taşı · R döndür · S ölçekle · O oda çiz · Q/E ±15° · Ctrl+D çoğalt · Del sil · Ctrl+Z/Y.</div>
    </div>
  );
}

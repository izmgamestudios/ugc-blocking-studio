// src/components/LeftPanel.tsx
// Prop library (drag onto the 2D plan or click to add) + layer manager.
import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { CATEGORIES, PRESETS, type PresetCategory, type PropPreset } from '../lib/library';
import { CAMERAS_LAYER, getLayers, layerOf, LIGHTS_LAYER, ROOMS_LAYER } from '../lib/layers';
import { PRESET_DND_TYPE } from './Plan2D';

function PresetIcon({ p }: { p: PropPreset }) {
  const [W, , D] = p.size;
  const m = Math.max(W, D) * 1.15;
  const vb = `${-m / 2} ${-m / 2} ${m} ${m}`;
  const parts = [...p.parts].sort((a, b) => a.pos[1] + a.size[1] / 2 - (b.pos[1] + b.size[1] / 2));
  return (
    <svg viewBox={vb} width="44" height="44" aria-hidden="true">
      {parts.map((part, i) => {
        const w = part.size[0] * W;
        const d = part.size[2] * D;
        const x = part.pos[0] * W;
        const z = part.pos[2] * D;
        const fill = part.tone === 'dark' ? '#596068' : part.tone === 'light' ? '#c9ccd1' : part.tone === 'accent' ? '#8f9f8a' : '#8a9098';
        const round = part.shape !== 'box' && (part.axis ?? 'y') === 'y';
        return round ? (
          <ellipse key={i} cx={x} cy={z} rx={Math.max(w, m * 0.02) / 2} ry={Math.max(d, m * 0.02) / 2} fill={fill} stroke="#2b2e33" strokeWidth={m * 0.012} />
        ) : (
          <rect key={i} x={x - w / 2} y={z - d / 2} width={Math.max(w, m * 0.02)} height={Math.max(d, m * 0.02)} fill={fill} stroke="#2b2e33" strokeWidth={m * 0.012} />
        );
      })}
    </svg>
  );
}

function Library() {
  const [cat, setCat] = useState<PresetCategory | 'Tümü'>('Tümü');
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    const needle = q.trim().toLocaleLowerCase('tr');
    return PRESETS.filter((p) => (cat === 'Tümü' || p.category === cat) && (!needle || p.name.toLocaleLowerCase('tr').includes(needle)));
  }, [cat, q]);
  return (
    <div className="library">
      <input type="search" placeholder="Obje ara…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Obje ara" />
      <div className="chips">
        {(['Tümü', ...CATEGORIES] as const).map((c) => (
          <button key={c} type="button" className={cat === c ? 'on' : ''} onClick={() => setCat(c)}>
            {c}
          </button>
        ))}
      </div>
      <div className="lib-grid">
        {list.map((p) => (
          <button
            key={p.id}
            type="button"
            className="lib-item"
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData(PRESET_DND_TYPE, p.id);
              e.dataTransfer.effectAllowed = 'copy';
            }}
            onClick={() => useStore.getState().addPreset(p.id)}
            title={`${p.name} · ${p.size.map((v) => v.toFixed(2)).join(' × ')} m — tıkla: seçili odaya ekle, sürükle: plana bırak`}
          >
            <PresetIcon p={p} />
            <span>{p.name}</span>
          </button>
        ))}
      </div>
      <div className="muted small">Kütüphane objeleri gri kutu primitive'lerinden oluşur; boyutu Inspector'dan ya da 3D'de “Ölçekle” ile değiştir.</div>
    </div>
  );
}

function Layers() {
  const scene = useStore((s) => s.scene);
  const selectedId = useStore((s) => s.selectedId);
  const selectedRoomId = useStore((s) => s.selectedRoomId);
  const st = useStore.getState();
  const [open, setOpen] = useState<Record<string, boolean>>({ mobilya: true });
  const [name, setName] = useState('');
  const layers = getLayers(scene);

  const itemsOf = (id: string): { id: string; name: string; room?: boolean }[] => {
    if (id === ROOMS_LAYER) return scene.rooms.map((r) => ({ id: r.id, name: `${r.code} · ${r.name}`, room: true }));
    if (id === CAMERAS_LAYER) return scene.cameras.map((c) => ({ id: c.id, name: `${c.name} · ${c.focalMm}mm` }));
    if (id === LIGHTS_LAYER) return scene.lights.map((l) => ({ id: l.id, name: `${l.name} · ${l.kelvin}K` }));
    return scene.props.filter((p) => layerOf(p) === id).map((p) => ({ id: p.id, name: p.name }));
  };

  return (
    <div className="layers">
      {layers.map((l, i) => {
        const items = itemsOf(l.id);
        const isOpen = !!open[l.id];
        return (
          <div key={l.id} className={`layer ${l.visible ? '' : 'hidden'}`}>
            <div className="layer-row">
              <button type="button" className="mini ghost" aria-label={isOpen ? 'Daralt' : 'Genişlet'} onClick={() => setOpen((o) => ({ ...o, [l.id]: !o[l.id] }))}>
                {isOpen ? '▾' : '▸'}
              </button>
              <button type="button" className={`mini ghost ${l.visible ? 'on-ic' : ''}`} title={l.visible ? 'Gizle' : 'Göster'} aria-label={l.visible ? `${l.name} gizle` : `${l.name} göster`} onClick={() => st.updateLayer(l.id, { visible: !l.visible })}>
                {l.visible ? '●' : '○'}
              </button>
              <button type="button" className={`mini ghost ${l.locked ? 'on-ic' : ''}`} title={l.locked ? 'Kilidi aç' : 'Kilitle'} aria-label={l.locked ? `${l.name} kilidini aç` : `${l.name} kilitle`} onClick={() => st.updateLayer(l.id, { locked: !l.locked })}>
                {l.locked ? '🔒︎' : '🔓︎'}
              </button>
              {l.builtin ? (
                <span className="layer-name">{l.name}</span>
              ) : (
                <input className="layer-name" value={l.name} maxLength={40} aria-label="Katman adı" onChange={(e) => st.updateLayer(l.id, { name: e.target.value })} />
              )}
              <span className="muted small">{items.length}</span>
              <button type="button" className="mini ghost" aria-label="Yukarı" disabled={i === 0} onClick={() => st.moveLayer(l.id, -1)}>▲</button>
              <button type="button" className="mini ghost" aria-label="Aşağı" disabled={i === layers.length - 1} onClick={() => st.moveLayer(l.id, 1)}>▼</button>
              {!l.builtin && (
                <button type="button" className="mini ghost danger" aria-label="Katmanı sil" onClick={() => st.removeLayer(l.id)}>✕</button>
              )}
            </div>
            {isOpen && (
              <div className="layer-items">
                {items.map((it) => {
                  const sel = it.room ? it.id === selectedRoomId : it.id === selectedId;
                  return (
                    <button
                      key={it.id}
                      type="button"
                      className={`layer-item ${sel ? 'sel' : ''}`}
                      disabled={l.locked || !l.visible}
                      onClick={() => {
                        if (it.room) {
                          st.selectRoom(it.id);
                          st.select(null);
                        } else st.select(it.id);
                      }}
                    >
                      {it.name}
                    </button>
                  );
                })}
                {!items.length && <div className="muted small">Boş</div>}
              </div>
            )}
          </div>
        );
      })}
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          st.addLayer(name.trim());
          setName('');
        }}
      >
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Yeni katman adı" maxLength={40} aria-label="Yeni katman adı" />
        <button type="submit">+ Katman</button>
      </form>
      <div className="muted small">Gizli katmanlar 2D/3D, kamera görünümü ve storyboard'da görünmez. Kilitli katmandaki objeler seçilip taşınamaz.</div>
    </div>
  );
}

export function LeftPanel() {
  const [tab, setTab] = useState<'lib' | 'layers'>('lib');
  return (
    <aside className="left">
      <div className="seg tabs">
        <button type="button" className={tab === 'lib' ? 'on' : ''} onClick={() => setTab('lib')}>Kütüphane</button>
        <button type="button" className={tab === 'layers' ? 'on' : ''} onClick={() => setTab('layers')}>Katmanlar</button>
      </div>
      {tab === 'lib' ? <Library /> : <Layers />}
    </aside>
  );
}

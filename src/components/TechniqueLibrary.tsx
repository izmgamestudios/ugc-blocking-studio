// src/components/TechniqueLibrary.tsx
// Technique library (L): Vineyard's techniques as shot recipes, UGC templates and the bibliography.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../store';
import { useUi, type LibraryTab } from '../ui';
import { foldTr } from '../lib/commands';
import { findEntity } from '../lib/scene';
import { CHAPTERS, cite, SOURCE, TECHNIQUES, type Technique } from '../lib/techniques';
import { TEMPLATES, TEMPLATE_MAP } from '../lib/templates';
import { TECHNIQUE_MAP } from '../lib/techniques';

const TABS: { id: LibraryTab; label: string }[] = [
  { id: 'techniques', label: 'Teknikler' },
  { id: 'templates', label: 'Şablonlar' },
  { id: 'sources', label: 'Kaynakça' },
];

export function TechniqueLibrary() {
  const tab = useUi((s) => s.libraryTab) ?? 'techniques';
  const close = () => useUi.getState().openLibrary(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="modal-backdrop" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="modal library-modal" role="dialog" aria-modal="true" aria-labelledby="lib-title">
        <div className="modal-head">
          <strong id="lib-title">Çekim teknikleri</strong>
          <div className="seg" role="tablist" aria-label="Kütüphane bölümleri">
            {TABS.map((t) => (
              <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'on' : ''} onClick={() => useUi.getState().openLibrary(t.id)}>
                {t.label}
              </button>
            ))}
          </div>
          <span className="muted small">Kaynak: {SOURCE.short}</span>
          <div className="spacer" />
          <button ref={closeRef} type="button" onClick={close}>Kapat <kbd>Esc</kbd></button>
        </div>
        <div className="modal-body">
          {tab === 'techniques' && <Techniques />}
          {tab === 'templates' && <Templates />}
          {tab === 'sources' && <Sources />}
        </div>
      </div>
    </div>
  );
}

function useTargetCamera() {
  const scene = useStore((s) => s.scene);
  const selectedId = useStore((s) => s.selectedId);
  const activeShotId = useStore((s) => s.activeShotId);
  const sel = findEntity(scene, selectedId);
  if (sel?.type === 'camera') return sel;
  const camId = scene.shots.find((x) => x.id === activeShotId)?.cameraId;
  return scene.cameras.find((c) => c.id === camId);
}

function Techniques() {
  const [q, setQ] = useState('');
  const [chapter, setChapter] = useState<string>('Tümü');
  const [onlyApplicable, setOnlyApplicable] = useState(false);
  const [openId, setOpenId] = useState<string | null>('front-to-top');
  const cam = useTargetCamera();

  const list = useMemo(() => {
    const words = foldTr(q).split(/\s+/).filter(Boolean);
    return TECHNIQUES.filter((t) => {
      if (chapter !== 'Tümü' && t.chapter !== chapter) return false;
      if (onlyApplicable && !t.recipe) return false;
      const hay = foldTr(`${t.name} ${t.aka ?? ''} ${t.summary} ${t.ugc}`);
      return words.every((w) => hay.includes(w));
    });
  }, [q, chapter, onlyApplicable]);
  const open = list.find((t) => t.id === openId) ?? list[0];

  return (
    <div className="lib-layout">
      <div className="lib-list">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Teknik ara… (vinç, zoom, pov)" aria-label="Teknik ara" />
        <div className="chips" role="group" aria-label="Bölüm">
          {['Tümü', ...CHAPTERS].map((c) => (
            <button key={c} type="button" aria-pressed={chapter === c} className={chapter === c ? 'on' : ''} onClick={() => setChapter(c)}>
              {c}
            </button>
          ))}
        </div>
        <label className="checks">
          <input type="checkbox" checked={onlyApplicable} onChange={(e) => setOnlyApplicable(e.target.checked)} /> Yalnızca uygulanabilir ({TECHNIQUES.filter((t) => t.recipe).length})
        </label>
        <ul className="tech-list" role="listbox" aria-label="Teknikler">
          {list.map((t) => (
            <li key={t.id} role="option" aria-selected={open?.id === t.id}>
              <button type="button" className={`tech-row ${open?.id === t.id ? 'on' : ''}`} onClick={() => setOpenId(t.id)}>
                <span className="tech-name">{t.name}</span>
                <span className="tech-meta">{t.recipe ? '▶' : '◇'} s. {t.page}</span>
              </button>
            </li>
          ))}
          {!list.length && <li className="muted small">Eşleşen teknik yok.</li>}
        </ul>
      </div>
      {open && <TechniqueCard t={open} camName={cam?.name} camId={cam?.id} />}
    </div>
  );
}

function TechniqueCard({ t, camName, camId }: { t: Technique; camName?: string; camId?: string }) {
  return (
    <article className="tech-card" aria-labelledby={`tech-${t.id}`}>
      <p className="eyebrow">{t.chapter} teknikleri · {cite(t)}</p>
      <h3 id={`tech-${t.id}`}>{t.name}</h3>
      {t.aka && <p className="muted small">{t.aka}</p>}
      <h4>Nedir?</h4>
      <p>{t.summary}</p>
      <h4>UGC’de kullanım</h4>
      <p>{t.ugc}</p>
      <div className="tech-actions">
        {t.recipe ? (
          <>
            <button type="button" className="primary" disabled={!camId} onClick={() => useStore.getState().applyTechnique(t.id, camId)}>
              {camId ? `${camName} kamerasına shot olarak ekle` : 'Önce bir kamera seç'}
            </button>
            <span className="muted small">Kamera yerinde kalır; hareket shot’ın keyframe’lerine yazılır.</span>
          </>
        ) : (
          <span className="muted small">◇ Referans kartı — greybox bunu simüle etmiyor; çekimde ve kurguda uygula.</span>
        )}
      </div>
      <p className="tech-cite small muted">
        Teknik adı ve sayfa: {SOURCE.citation} Açıklamalar özetlenmiştir, alıntı değildir.
      </p>
    </article>
  );
}

function Templates() {
  const scene = useStore((s) => s.scene);
  const selectedRoomId = useStore((s) => s.selectedRoomId);
  const sets = scene.rooms.filter((r) => r.isSet);
  const [roomId, setRoomId] = useState<string>(selectedRoomId ?? sets[0]?.id ?? '');

  return (
    <div className="tpl-wrap">
      <label className="text tpl-room">
        Uygulanacak set
        <select value={roomId} onChange={(e) => setRoomId(e.target.value)}>
          {sets.map((r) => (
            <option key={r.id} value={r.id}>{r.code} · {r.name}</option>
          ))}
        </select>
      </label>
      <div className="tpl-grid">
        {TEMPLATES.map((tpl) => (
          <article key={tpl.id} className="tpl-card">
            <h3>{tpl.name}</h3>
            <p className="muted small">{tpl.description}</p>
            <ol className="tpl-steps">
              {tpl.steps.map((s) => {
                const tech = TECHNIQUE_MAP[s.technique];
                return (
                  <li key={s.title}>
                    <span>{s.title}</span>
                    <span className="muted small">{tech?.name} · s. {tech?.page}</span>
                  </li>
                );
              })}
            </ol>
            <button
              type="button"
              className="primary wide"
              disabled={!roomId}
              onClick={() => {
                useStore.getState().applyTemplate(TEMPLATE_MAP[tpl.id].id, roomId);
                useUi.getState().openLibrary(null);
              }}
            >
              Sete uygula
            </button>
          </article>
        ))}
      </div>
    </div>
  );
}

function Sources() {
  return (
    <div className="sources">
      <h3>Kaynakça</h3>
      <ol>
        <li>
          <p>{SOURCE.citation}</p>
          <p className="muted small">
            Teknik kütüphanesindeki teknik adları, bölüm düzeni ve sayfa numaraları bu esere dayanır. Açıklamalar ve UGC uyarlamaları bu proje için
            yeniden yazılmış kısa özetlerdir; eserden alıntı içermez. Kitabın tamamı için yayınevi baskısına başvurun.
          </p>
        </li>
        <li>
          <p>UGC House — Set Bible (2026). Proje içi tasarım kaynağı: set ölçüleri, A/B/C açı sistemi, house ışık standardı. <code>data/ugc-house.json</code>.</p>
        </li>
      </ol>
      <p className="muted small">Ayrıntılı kaynakça ve kullanım notları: depo içinde <code>docs/KAYNAKCA.md</code>.</p>
    </div>
  );
}

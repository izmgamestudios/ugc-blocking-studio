// src/components/Toolbar.tsx
import { useEffect, useRef, useState } from 'react';
import { createUgcHouse, emptyScene, useStore } from '../store';
import { apiAvailable, downloadBlob, listScenes, loadScene, saveScene, slug, type SceneMeta } from '../lib/api';
import { isSceneDoc } from '../lib/scene';

export function Toolbar() {
  const mode = useStore((s) => s.transformMode);
  const cutaway = useStore((s) => s.cutaway);
  const sketch = useStore((s) => s.editorSketch);
  const canUndo = useStore((s) => s.past.length > 0);
  const canRedo = useStore((s) => s.future.length > 0);
  const name = useStore((s) => s.scene.name);
  const st = useStore.getState();
  const [remote, setRemote] = useState<SceneMeta[] | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [online, setOnline] = useState<boolean | null>(null);
  useEffect(() => {
    void apiAvailable().then(setOnline);
  }, []);

  const refreshRemote = async () => {
    try {
      setRemote(await listScenes());
    } catch {
      setRemote([]);
      st.notify('Sunucu yok — sahneler tarayıcıda otomatik kaydediliyor.');
    }
  };

  const onSave = async () => {
    const doc = useStore.getState().scene;
    if (online === false) {
      downloadBlob(new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' }), `${slug(doc.name)}.scene.json`);
      st.notify('Demo modu: sahne JSON olarak indirildi (tarayıcıda da otomatik kaydediliyor).');
      return;
    }
    try {
      await saveScene(doc);
      st.notify(`Kaydedildi: data/scenes/${doc.id}.json`);
    } catch {
      downloadBlob(new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' }), `${slug(doc.name)}.scene.json`);
      st.notify('Sunucuya ulaşılamadı — JSON olarak indirildi.');
    }
  };

  const onImport = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) {
      st.notify('Dosya çok büyük (maks. 5 MB).');
      return;
    }
    try {
      const parsed: unknown = JSON.parse(await f.text());
      if (!isSceneDoc(parsed)) throw new Error('invalid');
      st.setScene(parsed);
      st.notify(`Yüklendi: ${parsed.name}`);
    } catch {
      st.notify('Geçersiz sahne dosyası.');
    }
  };

  return (
    <header className="toolbar">
      <div className="brand">
        <span className="logo" aria-hidden="true">▣</span> UGC Blocking Studio
      </div>
      {online === false && (
        <span className="demo-badge" title="Sunucu yok: sahne tarayıcıda (localStorage) otomatik kaydedilir; JSON indir / içe aktar ile taşı.">
          DEMO · sunucusuz
        </span>
      )}
      <input className="scene-name" value={name} aria-label="Sahne adı" maxLength={80} onChange={(e) => st.rename(e.target.value)} />

      <div className="group">
        <button type="button" onClick={() => { if (confirm('UGC House preset yüklensin mi? Kaydedilmemiş değişiklikler gider.')) st.setScene(createUgcHouse()); }}>UGC House</button>
        <button type="button" onClick={() => { if (confirm('Boş sahne açılsın mı?')) st.setScene(emptyScene()); }}>Yeni</button>
        <button type="button" onClick={onSave}>{online === false ? 'JSON indir' : 'Kaydet'}</button>
        {online !== false && (
        <select
          aria-label="Sunucudan aç"
          value=""
          onFocus={refreshRemote}
          onChange={async (e) => {
            const id = e.target.value;
            if (!id) return;
            try {
              st.setScene(await loadScene(id));
            } catch {
              st.notify('Sahne açılamadı.');
            }
          }}
        >
          <option value="">Aç…</option>
          {(remote ?? []).map((m) => (
            <option key={m.id} value={m.id}>
              {m.name} · {new Date(m.updatedAt).toLocaleString('tr-TR')}
            </option>
          ))}
        </select>
        )}
        <button type="button" onClick={() => fileRef.current?.click()}>İçe aktar</button>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => { void onImport(e.target.files?.[0]); e.target.value = ''; }} />
      </div>

      <div className="group">
        <button type="button" disabled={!canUndo} onClick={st.undo} title="Ctrl+Z">↶</button>
        <button type="button" disabled={!canRedo} onClick={st.redo} title="Ctrl+Y">↷</button>
      </div>

      <div className="group seg">
        <button type="button" className={mode === 'translate' ? 'on' : ''} onClick={() => st.setTransformMode('translate')} title="G">Taşı</button>
        <button type="button" className={mode === 'rotate' ? 'on' : ''} onClick={() => st.setTransformMode('rotate')} title="R">Döndür</button>
        <button type="button" className={mode === 'scale' ? 'on' : ''} onClick={() => st.setTransformMode('scale')} title="S">Ölçekle</button>
      </div>

      <div className="group">
        <span className="muted">Ekle:</span>
        <button type="button" onClick={() => st.addProp('box')}>Kutu</button>
        <button type="button" onClick={() => st.addProp('cylinder')}>Silindir</button>
        <button type="button" onClick={() => st.addProp('person')}>Creator</button>
        <button type="button" onClick={() => st.addProp('wall')}>Duvar</button>
        <button type="button" onClick={() => st.setTool('room')} title="O — planda sürükleyerek çiz">▭ Oda çiz</button>
        <button type="button" onClick={st.addCamera}>+ Kamera</button>
        <button type="button" onClick={() => st.addLight('key')}>+ Key</button>
        <button type="button" onClick={() => st.addLight('practical')}>+ Practical</button>
      </div>

      <div className="group">
        <button type="button" className={cutaway ? 'on' : ''} onClick={st.toggleCutaway} title="3D görünümde duvarları alçalt">Cutaway</button>
        <button type="button" className={sketch ? 'on' : ''} onClick={st.toggleEditorSketch}>Eskiz 3D</button>
      </div>
    </header>
  );
}

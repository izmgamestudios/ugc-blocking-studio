// src/lib/fileActions.ts
// Scene file operations shared by the File menu, shortcuts and command search.
import { createUgcHouse, emptyScene, useStore } from '../store';
import { useUi } from '../ui';
import { downloadBlob, listScenes, loadScene, saveScene, slug, type SceneMeta } from './api';
import { isSceneDoc } from './scene';

const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

function downloadJson() {
  const doc = useStore.getState().scene;
  downloadBlob(new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' }), `${slug(doc.name)}.scene.json`);
}

export function newScene() {
  if (confirm('Boş sahne açılsın mı?')) useStore.getState().setScene(emptyScene());
}

export function loadPreset() {
  if (confirm('UGC House preset (S1: 3 set) yüklensin mi? Kaydedilmemiş değişiklikler gider.')) useStore.getState().setScene(createUgcHouse());
}

/** Every Set Bible set (S1–S3) with its A/B/C cameras and shots: 9 sets, 27 cameras. */
export function loadPresetAll() {
  if (confirm('UGC House (9 set, 27 kamera) yüklensin mi? Kaydedilmemiş değişiklikler gider.')) useStore.getState().setScene(createUgcHouse(['S1', 'S2', 'S3']));
}

export async function save() {
  const st = useStore.getState();
  if (useUi.getState().online === false) {
    downloadJson();
    st.notify('Demo modu: sahne JSON olarak indirildi (tarayıcıda da otomatik kaydediliyor).');
    return;
  }
  try {
    await saveScene(st.scene);
    st.notify(`Kaydedildi: data/scenes/${st.scene.id}.json`);
  } catch {
    downloadJson();
    st.notify('Sunucuya ulaşılamadı — JSON olarak indirildi.');
  }
}

export function exportJson() {
  downloadJson();
  useStore.getState().notify('Sahne JSON olarak indirildi.');
}

/** Opens the OS file picker; the hidden input lives in the menu bar. */
export function pickImportFile() {
  document.getElementById('scene-import-input')?.click();
}

export async function importFile(f: File | undefined) {
  if (!f) return;
  const st = useStore.getState();
  if (f.size > MAX_IMPORT_BYTES) {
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
}

export async function remoteScenes(): Promise<SceneMeta[]> {
  try {
    return await listScenes();
  } catch {
    return [];
  }
}

export async function openRemote(id: string) {
  try {
    useStore.getState().setScene(await loadScene(id));
  } catch {
    useStore.getState().notify('Sahne açılamadı.');
  }
}

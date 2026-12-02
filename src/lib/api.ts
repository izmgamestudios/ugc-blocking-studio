// src/lib/api.ts
// Thin client for the local Node API (server/index.mjs). Every call fails soft so the app works offline.
import type { SceneDoc } from '../types';
import { isSceneDoc } from './scene';

export interface SceneMeta {
  id: string;
  name: string;
  updatedAt: string;
}

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
}

/** true when the Node API answers (local / self-hosted); false on static hosting such as GitHub Pages. */
export async function apiAvailable(timeoutMs = 2500): Promise<boolean> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch('./api/health', { signal: ctl.signal, cache: 'no-store' });
    if (!res.ok || !(res.headers.get('content-type') ?? '').includes('application/json')) return false;
    const body = (await res.json()) as { ok?: boolean };
    return body.ok === true;
  } catch {
    return false;
  } finally {
    clearTimeout(t);
  }
}

export async function listScenes(): Promise<SceneMeta[]> {
  return json<SceneMeta[]>(await fetch('./api/scenes'));
}

export async function loadScene(id: string): Promise<SceneDoc> {
  if (!ID_RE.test(id)) throw new Error('Geçersiz sahne id');
  const doc = await json<unknown>(await fetch(`./api/scenes/${encodeURIComponent(id)}`));
  if (!isSceneDoc(doc)) throw new Error('Sahne dosyası bozuk');
  return doc;
}

export async function saveScene(doc: SceneDoc): Promise<SceneMeta> {
  if (!ID_RE.test(doc.id)) throw new Error('Geçersiz sahne id');
  return json<SceneMeta>(
    await fetch(`./api/scenes/${encodeURIComponent(doc.id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(doc),
    }),
  );
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const slug = (s: string): string =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ı/g, 'i')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'scene';

// src/lib/cmrtdz.ts
// .cmrtdz — UGC Blocking Studio camera-motion package: gzip-compressed JSON holding a scene and/or
// the phone motion logs recorded for it. Uses the platform CompressionStream (no extra library).
import type { MotionLog, SceneDoc } from '../types';
import { isMotionLog } from '../motion/log';
import { isSceneDoc } from './scene';

export const CMRTDZ_EXT = '.cmrtdz';
export const CMRTDZ_MIME = 'application/x-cmrtdz';
export const CMRTDZ_VERSION = 1;
/** Refuse larger files before reading them. */
export const MAX_COMPRESSED_BYTES = 50 * 1024 * 1024;
/** Stop inflating past this size (guards against decompression bombs). */
export const MAX_JSON_BYTES = 200 * 1024 * 1024;

export interface CmrtdzFile {
  format: 'cmrtdz';
  version: number;
  app: string;
  exportedAt: string;
  scene?: SceneDoc;
  motionLogs: MotionLog[];
}

export function makeCmrtdz(scene: SceneDoc | undefined, motionLogs: MotionLog[], now = new Date()): CmrtdzFile {
  return { format: 'cmrtdz', version: CMRTDZ_VERSION, app: 'UGC Blocking Studio', exportedAt: now.toISOString(), scene, motionLogs };
}

async function readAll(stream: ReadableStream<Uint8Array>, limit: number): Promise<Uint8Array> {
  const reader = stream.getReader();
  const parts: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel();
      throw new Error('Dosya açıldığında çok büyük (> 200 MB).');
    }
    parts.push(value);
  }
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.byteLength;
  }
  return out;
}

export async function encodeCmrtdz(file: CmrtdzFile): Promise<Blob> {
  const json = new Blob([JSON.stringify(file)], { type: 'application/json' });
  const gz = await new Response(json.stream().pipeThrough(new CompressionStream('gzip'))).blob();
  return new Blob([gz], { type: CMRTDZ_MIME });
}

/** Reads a .cmrtdz (gzip, or plain JSON for hand-edited files) and validates every part. */
export async function decodeCmrtdz(blob: Blob): Promise<CmrtdzFile> {
  if (blob.size > MAX_COMPRESSED_BYTES) throw new Error('Dosya çok büyük (maks. 50 MB).');
  const head = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
  const gzipped = head[0] === 0x1f && head[1] === 0x8b;
  const bytes = gzipped ? await readAll(blob.stream().pipeThrough(new DecompressionStream('gzip')), MAX_JSON_BYTES) : new Uint8Array(await blob.arrayBuffer());
  let data: unknown;
  try {
    data = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new Error('Geçersiz .cmrtdz: JSON okunamadı.');
  }
  const d = data as Partial<CmrtdzFile>;
  if (!d || d.format !== 'cmrtdz') throw new Error('Bu bir .cmrtdz dosyası değil.');
  if (typeof d.version !== 'number' || d.version > CMRTDZ_VERSION) throw new Error(`Desteklenmeyen .cmrtdz sürümü (${String(d.version)}).`);
  if (d.scene !== undefined && !isSceneDoc(d.scene)) throw new Error('Geçersiz .cmrtdz: sahne bozuk.');
  const logs = Array.isArray(d.motionLogs) ? d.motionLogs : [];
  if (!logs.every(isMotionLog)) throw new Error('Geçersiz .cmrtdz: hareket logu bozuk.');
  return { format: 'cmrtdz', version: d.version, app: String(d.app ?? ''), exportedAt: String(d.exportedAt ?? ''), scene: d.scene, motionLogs: logs };
}

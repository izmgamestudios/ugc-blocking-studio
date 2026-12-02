// src/diagnostics/checks.ts
// Beta device test: what this phone/browser can do for each studio feature, in ~15 s.
// Every check is defensive (never throws) and explains the result in plain words.
import { APP_VERSION } from '../version';
import { pickMime } from '../media/MediaOverlay';
import { peerOptions } from '../media/phone';

export type Status = 'ok' | 'warn' | 'fail' | 'skip';

export interface CheckResult {
  id: string;
  /** Feature this check stands for, as users know it. */
  feature: string;
  status: Status;
  detail: string;
}

export interface Report {
  app: string;
  at: string;
  userAgent: string;
  viewport: string;
  results: CheckResult[];
}

const ok = (id: string, feature: string, detail: string): CheckResult => ({ id, feature, status: 'ok', detail });
const warn = (id: string, feature: string, detail: string): CheckResult => ({ id, feature, status: 'warn', detail });
const fail = (id: string, feature: string, detail: string): CheckResult => ({ id, feature, status: 'fail', detail });
const skip = (id: string, feature: string, detail: string): CheckResult => ({ id, feature, status: 'skip', detail });

const timeout = <T>(p: Promise<T>, ms: number, fallback: T): Promise<T> =>
  Promise.race([p, new Promise<T>((r) => setTimeout(() => r(fallback), ms))]);

// ---------- quick checks (no permission prompts) ----------

export function checkSecure(): CheckResult {
  return window.isSecureContext
    ? ok('secure', 'HTTPS', 'Güvenli bağlam: kamera ve sensörler istenebilir.')
    : fail('secure', 'HTTPS', 'Sayfa HTTPS değil: telefon kamerası ve hareket sensörü açılamaz.');
}

export function checkScreen(): CheckResult {
  const dpr = window.devicePixelRatio || 1;
  const touch = navigator.maxTouchPoints || 0;
  const w = window.innerWidth;
  const detail = `${w}×${window.innerHeight} @${dpr}x · dokunmatik ${touch > 0 ? `${touch} nokta` : 'yok'} · ${w <= 760 ? 'mobil yerleşim' : 'masaüstü yerleşim'}`;
  return ok('screen', 'Ekran', detail);
}

export function checkWebGL(): CheckResult {
  try {
    const c = document.createElement('canvas');
    const gl2 = c.getContext('webgl2');
    const gl = gl2 ?? c.getContext('webgl');
    if (!gl) return fail('webgl', '3D görünüm', 'WebGL yok: 3D greybox ve kamera önizleme çalışmaz.');
    const max = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
    return ok('webgl', '3D görünüm', `${gl2 ? 'WebGL 2' : 'WebGL 1'} · max doku ${max}px`);
  } catch {
    return fail('webgl', '3D görünüm', 'WebGL başlatılamadı.');
  }
}

export function checkRecording(): CheckResult {
  if (typeof MediaRecorder === 'undefined') return fail('rec', 'Kayıt (WebM/MP4)', 'MediaRecorder yok: kompozit kayıt ve canlı klip kaydı çalışmaz.');
  if (!('captureStream' in HTMLCanvasElement.prototype)) return fail('rec', 'Kayıt (WebM/MP4)', 'Kanvas kaydı (captureStream) yok.');
  const mime = pickMime();
  return mime ? ok('rec', 'Kayıt (WebM/MP4)', `Kayıt biçimi: ${mime}`) : warn('rec', 'Kayıt (WebM/MP4)', 'Desteklenen kayıt biçimi bulunamadı.');
}

export async function checkMp4Export(): Promise<CheckResult> {
  const VE = (globalThis as { VideoEncoder?: { isConfigSupported(c: unknown): Promise<{ supported?: boolean }> } }).VideoEncoder;
  if (!VE) return warn('mp4', 'MP4 dışa aktarma (Ctrl+F12)', 'WebCodecs yok: MP4 dışa aktarma çalışmaz; kompozit WebM kaydı kullanılabilir.');
  try {
    const r = await VE.isConfigSupported({ codec: 'avc1.640028', width: 1080, height: 1920, bitrate: 8_000_000, framerate: 30 });
    return r.supported ? ok('mp4', 'MP4 dışa aktarma (Ctrl+F12)', 'H.264 1080×1920 kodlanabiliyor.') : warn('mp4', 'MP4 dışa aktarma (Ctrl+F12)', 'H.264 1080p desteklenmiyor; 720p dene.');
  } catch {
    return warn('mp4', 'MP4 dışa aktarma (Ctrl+F12)', 'Kodlayıcı sorgulanamadı.');
  }
}

export function checkCmrtdz(): CheckResult {
  return typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined'
    ? ok('cmrtdz', '.cmrtdz içe/dışa aktarma', 'gzip sıkıştırma var.')
    : fail('cmrtdz', '.cmrtdz içe/dışa aktarma', 'CompressionStream yok (Safari 16.4+ / Chrome 80+ gerekir).');
}

export async function checkStorage(): Promise<CheckResult> {
  try {
    const est = await navigator.storage?.estimate?.();
    if (!est?.quota) return warn('storage', 'Yerel kayıt', 'Depolama kotası okunamadı.');
    const mb = (n = 0) => Math.round(n / 1024 / 1024);
    return ok('storage', 'Yerel kayıt', `${mb(est.usage)} MB kullanılıyor / ${mb(est.quota)} MB kota`);
  } catch {
    return warn('storage', 'Yerel kayıt', 'Depolama bilgisi alınamadı.');
  }
}

export async function checkAiBackground(): Promise<CheckResult> {
  // 128-bit SIMD module: MediaPipe runs much faster with it.
  const simd = WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]));
  try {
    const url = new URL(`${import.meta.env.BASE_URL}models/selfie_segmenter.tflite`, document.baseURI).href;
    const res = await timeout(fetch(url, { method: 'HEAD', cache: 'no-store' }), 6000, null);
    if (!res || !res.ok) return warn('ai', 'AI arka plan silme', `Model dosyasına ulaşılamadı${res ? ` (HTTP ${res.status})` : ''}.`);
    return simd ? ok('ai', 'AI arka plan silme', 'Model erişilebilir · WASM SIMD var.') : warn('ai', 'AI arka plan silme', 'Model erişilebilir ama WASM SIMD yok: yavaş çalışabilir.');
  } catch {
    return warn('ai', 'AI arka plan silme', 'Model kontrol edilemedi.');
  }
}

export async function checkArSupport(): Promise<CheckResult> {
  const xr = (navigator as unknown as { xr?: { isSessionSupported(m: string): Promise<boolean> } }).xr;
  if (!xr) return warn('xr', 'AR 6DoF (konum + dönüş)', 'WebXR yok: yalnızca jiroskop (dönüş) takibi kullanılabilir. AR için ARCore destekli Android + Chrome gerekir.');
  const yes = await timeout(xr.isSessionSupported('immersive-ar').catch(() => false), 4000, false);
  return yes ? ok('xr', 'AR 6DoF (konum + dönüş)', 'immersive-ar destekleniyor.') : warn('xr', 'AR 6DoF (konum + dönüş)', 'Bu cihazda AR oturumu yok: jiroskop takibi kullanılabilir.');
}

/** Can this device reach the public internet through NAT (STUN server-reflexive candidate)? */
export async function checkNat(): Promise<CheckResult> {
  if (typeof RTCPeerConnection === 'undefined') return fail('nat', 'Telefon bağlantısı (WebRTC)', 'WebRTC yok: telefon kamerası bağlanamaz.');
  const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
  const types = new Set<string>();
  pc.onicecandidate = (e) => {
    const m = e.candidate && / typ (\w+)/.exec(e.candidate.candidate);
    if (m) types.add(m[1]);
  };
  try {
    pc.createDataChannel('probe');
    await pc.setLocalDescription(await pc.createOffer());
    await timeout(new Promise<void>((r) => (pc.onicegatheringstatechange = () => pc.iceGatheringState === 'complete' && r())), 5000, undefined);
  } catch {
    /* fall through with whatever was gathered */
  } finally {
    pc.close();
  }
  if (types.has('srflx')) return ok('nat', 'Telefon bağlantısı (WebRTC)', `NAT geçişi çalışıyor (${[...types].join(', ')}).`);
  if (types.has('host')) return warn('nat', 'Telefon bağlantısı (WebRTC)', 'Yalnızca yerel ağ adayı: telefon ve bilgisayar aynı Wi-Fi’da olmalı (TURN yok).');
  return fail('nat', 'Telefon bağlantısı (WebRTC)', 'ICE adayı toplanamadı: ağ WebRTC’yi engelliyor olabilir.');
}

export async function checkSignaling(): Promise<CheckResult> {
  try {
    const { Peer } = await import('peerjs');
    const peer = new Peer(peerOptions());
    const res = await timeout(
      new Promise<'open' | 'error'>((r) => {
        peer.once('open', () => r('open'));
        peer.once('error', () => r('error'));
      }),
      8000,
      'timeout' as const,
    );
    peer.destroy();
    if (res === 'open') return ok('signal', 'Telefon eşleştirme (QR)', 'Eşleştirme sunucusuna bağlanıldı.');
    return fail('signal', 'Telefon eşleştirme (QR)', res === 'timeout' ? 'Eşleştirme sunucusu 8 sn içinde yanıt vermedi.' : 'Eşleştirme sunucusu bağlantıyı reddetti.');
  } catch {
    return fail('signal', 'Telefon eşleştirme (QR)', 'PeerJS yüklenemedi.');
  }
}

/** Frames per second the page can render, measured over `ms`. */
export function measureFps(ms = 1500): Promise<number> {
  return new Promise((resolve) => {
    let frames = 0;
    const start = performance.now();
    const tick = (t: number) => {
      frames++;
      if (t - start < ms) requestAnimationFrame(tick);
      else resolve(Math.round((frames * 1000) / (t - start)));
    };
    requestAnimationFrame(tick);
  });
}

export async function checkPerformance(): Promise<CheckResult> {
  const fps = await measureFps();
  if (fps >= 50) return ok('fps', 'Akıcılık', `${fps} fps`);
  if (fps >= 28) return warn('fps', 'Akıcılık', `${fps} fps: 3D ve kayıt biraz takılabilir.`);
  return fail('fps', 'Akıcılık', `${fps} fps: kayıtlar kare atlayabilir.`);
}

// ---------- checks that need a tap / permission ----------

export async function checkCamera(): Promise<CheckResult> {
  if (!navigator.mediaDevices?.getUserMedia) return fail('camera', 'Kamera', 'getUserMedia yok (HTTPS gerekli).');
  try {
    const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1080 }, height: { ideal: 1920 } }, audio: false });
    const st = s.getVideoTracks()[0]?.getSettings();
    s.getTracks().forEach((t) => t.stop());
    return ok('camera', 'Kamera', `Açıldı: ${st?.width ?? '?'}×${st?.height ?? '?'} @${Math.round(st?.frameRate ?? 0)} fps`);
  } catch (e) {
    const name = e instanceof DOMException ? e.name : 'Error';
    return fail('camera', 'Kamera', name === 'NotAllowedError' ? 'Kamera izni verilmedi.' : `Kamera açılamadı (${name}).`);
  }
}

export async function checkGyro(): Promise<CheckResult> {
  if (typeof DeviceOrientationEvent === 'undefined') return fail('gyro', 'Jiroskop takibi', 'DeviceOrientation yok: telefon hareketi kameraya aktarılamaz.');
  const DOE = DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> };
  if (DOE.requestPermission) {
    const r = await DOE.requestPermission().catch(() => 'denied');
    if (r !== 'granted') return fail('gyro', 'Jiroskop takibi', 'Hareket sensörü izni verilmedi (iOS: Ayarlar → Safari → Hareket ve Yönlendirme).');
  }
  const got = await timeout(
    new Promise<number>((resolve) => {
      let n = 0;
      const t0 = performance.now();
      const on = (e: DeviceOrientationEvent) => {
        if (e.alpha === null) return;
        n++;
        if (performance.now() - t0 > 1000) {
          window.removeEventListener('deviceorientation', on);
          resolve(n);
        }
      };
      window.addEventListener('deviceorientation', on);
    }),
    2500,
    0,
  );
  if (!got) return fail('gyro', 'Jiroskop takibi', 'Sensör verisi gelmedi: cihazda jiroskop yok ya da kapalı.');
  return got >= 20 ? ok('gyro', 'Jiroskop takibi', `~${got} örnek/sn`) : warn('gyro', 'Jiroskop takibi', `Yalnızca ~${got} örnek/sn: takip kesik görünebilir.`);
}

// ---------- report ----------

export async function runQuickChecks(): Promise<CheckResult[]> {
  const sync = [checkSecure(), checkScreen(), checkWebGL(), checkRecording(), checkCmrtdz()];
  const asyncs = await Promise.all([checkMp4Export(), checkStorage(), checkAiBackground(), checkArSupport(), checkNat(), checkSignaling(), checkPerformance()]);
  return [...sync, ...asyncs];
}

export const SKIPPED_INTERACTIVE: CheckResult[] = [
  skip('camera', 'Kamera', '“Kamera ve sensör testi” ile çalıştır.'),
  skip('gyro', 'Jiroskop takibi', '“Kamera ve sensör testi” ile çalıştır.'),
];

export function makeReport(results: CheckResult[], now = new Date()): Report {
  return {
    app: `UGC Blocking Studio ${APP_VERSION}`,
    at: now.toISOString(),
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
    viewport: typeof window !== 'undefined' ? `${window.innerWidth}×${window.innerHeight}@${window.devicePixelRatio}` : '',
    results,
  };
}

const ICON: Record<Status, string> = { ok: '✓', warn: '!', fail: '✕', skip: '·' };

/** Plain-text report for pasting into a message or the feedback form. */
export function reportText(r: Report): string {
  const lines = [`${r.app} · cihaz testi · ${r.at}`, r.userAgent, `Ekran ${r.viewport}`, ''];
  for (const c of r.results) lines.push(`${ICON[c.status]} ${c.feature}: ${c.detail}`);
  const fails = r.results.filter((c) => c.status === 'fail').length;
  const warns = r.results.filter((c) => c.status === 'warn').length;
  lines.push('', `Özet: ${r.results.length - fails - warns} tamam · ${warns} uyarı · ${fails} hata`);
  return lines.join('\n');
}

/** Worst status first, then the order the checks ran. */
export function sortResults(results: CheckResult[]): CheckResult[] {
  const rank: Record<Status, number> = { fail: 0, warn: 1, skip: 2, ok: 3 };
  return results.map((r, i) => ({ r, i })).sort((a, b) => rank[a.r.status] - rank[b.r.status] || a.i - b.i).map((x) => x.r);
}

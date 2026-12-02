// src/media/PhoneModal.tsx
// Studio side of the phone camera: QR to scan, link to share, connected phones.
import { useEffect, useRef, useState } from 'react';
import { useUi } from '../ui';
import { onPhones, phoneUrl, startHost, type PhoneConn } from './phone';

export function PhoneModal() {
  const close = () => useUi.getState().setPhoneOpen(false);
  const [url, setUrl] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [phones, setPhones] = useState<PhoneConn[]>([]);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    const off = onPhones(setPhones);
    (async () => {
      try {
        const id = await startHost();
        const link = phoneUrl(id);
        setUrl(link);
        const QR = await import('qrcode');
        setQr(await QR.toDataURL(link, { margin: 1, width: 320, color: { dark: '#1b1c1f', light: '#ffffff' } }));
      } catch {
        setErr('Bağlantı sunucusuna ulaşılamadı. İnternet bağlantısını kontrol et ve tekrar dene.');
      }
    })();
    return () => {
      window.removeEventListener('keydown', onKey);
      off();
    };
  }, []);

  return (
    <div className="modal-backdrop" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="modal small-modal" role="dialog" aria-modal="true" aria-labelledby="phone-title">
        <div className="modal-head">
          <strong id="phone-title">Telefonu kamera olarak bağla</strong>
          <div className="spacer" />
          <button ref={closeRef} type="button" onClick={close}>Kapat <kbd>Esc</kbd></button>
        </div>
        <div className="modal-body phone-body">
          {err && <p className="error">{err}</p>}
          {!err && !qr && <p className="muted">Bağlantı hazırlanıyor…</p>}
          {qr && <img className="qr" src={qr} alt="Telefon kamera bağlantısı için QR kod" width={240} height={240} />}
          <ol className="small">
            <li>Telefonun kamerasıyla QR’ı okut (ya da linki telefona gönder).</li>
            <li>Telefonda ön/arka kamerayı ve sahnedeki kamerayı (ör. MT-B) seç, “Yayınla”ya bas.</li>
            <li>Görüntü Medya katmanı olarak gelir; seçilen kamera ekrandayken görünür. Telefondaki ● ile canlı yayın timeline’a klip olarak kaydedilir.</li>
          </ol>
          {url && (
            <div className="row">
              <input readOnly value={url} aria-label="Telefon bağlantı linki" onFocus={(e) => e.currentTarget.select()} />
              <button type="button" onClick={() => void navigator.clipboard?.writeText(url)}>Kopyala</button>
            </div>
          )}
          <h4>Bağlı telefonlar</h4>
          <ul className="small">
            {phones.map((p) => (
              <li key={p.peerId}>{p.name}{p.layerId ? ' · yayında' : ' · bekleniyor'}</li>
            ))}
            {!phones.length && <li className="muted">Henüz yok.</li>}
          </ul>
          <p className="muted small">
            Görüntü telefondan stüdyoya doğrudan (WebRTC, şifreli) gider; PeerJS sunucusu yalnızca eşleştirme yapar. En iyi sonuç için iki cihaz aynı Wi-Fi’da olsun. Telefon tarayıcısı kamera için HTTPS ister (GitHub Pages demosu HTTPS’tir).
          </p>
        </div>
      </div>
    </div>
  );
}

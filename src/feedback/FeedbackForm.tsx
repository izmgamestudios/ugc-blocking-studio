// src/feedback/FeedbackForm.tsx
// Beta feedback form: type, message, optional device report / camera snapshot / e-mail (with consent).
import { useMemo, useState } from 'react';
import { downloadBlob } from '../lib/api';
import {
  contributions,
  countContribution,
  feedbackConfig,
  feedbackText,
  KIND_LABEL,
  LIMITS,
  sendFeedback,
  toRow,
  validate,
  type FeedbackKind,
  type FeedbackPage,
} from './feedback';

/** Camera view (3D + media overlay) as a small JPEG data URL, or undefined outside the studio. */
export function snapshotCameraView(maxW = 360): string | undefined {
  const frame = document.querySelector<HTMLElement>('.camview-frame');
  const gl = frame?.querySelector<HTMLCanvasElement>('canvas:not(.media-overlay)');
  if (!frame || !gl || !gl.width) return undefined;
  const overlay = frame.querySelector<HTMLCanvasElement>('canvas.media-overlay');
  const w = Math.min(maxW, gl.width);
  const h = Math.round((gl.height * w) / gl.width);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return undefined;
  ctx.drawImage(gl, 0, 0, w, h);
  if (overlay && overlay.style.display !== 'none' && overlay.width) ctx.drawImage(overlay, 0, 0, w, h);
  for (const q of [0.72, 0.55, 0.4]) {
    const url = c.toDataURL('image/jpeg', q);
    if (url.length <= LIMITS.screenshot) return url;
  }
  return undefined;
}

type Phase = 'edit' | 'sending' | 'sent' | 'offline';

export function FeedbackForm({ page, deviceReport, onClose }: { page: FeedbackPage; deviceReport?: string; onClose?: () => void }) {
  const [kind, setKind] = useState<FeedbackKind>(deviceReport ? 'bug' : 'idea');
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [withReport, setWithReport] = useState(!!deviceReport);
  const [withShot, setWithShot] = useState(page === 'studio');
  const [errors, setErrors] = useState<string[]>([]);
  const [phase, setPhase] = useState<Phase>('edit');
  const [note, setNote] = useState('');
  const [count, setCount] = useState(contributions());
  const cfg = useMemo(() => feedbackConfig(), []);
  const screenshot = useMemo(() => (page === 'studio' ? snapshotCameraView() : undefined), [page]);

  const build = () =>
    toRow(
      { kind, message, email, consentContact: consent, page, deviceReport: withReport ? deviceReport : undefined, screenshot: withShot ? screenshot : undefined },
      { userAgent: navigator.userAgent, viewport: `${window.innerWidth}×${window.innerHeight}@${window.devicePixelRatio}` },
    );

  const submit = async () => {
    const errs = validate({ kind, message, email, consentContact: consent, page, screenshot: withShot ? screenshot : undefined });
    setErrors(errs);
    if (errs.length) return;
    setPhase('sending');
    const row = build();
    const res = await sendFeedback(row, cfg);
    if (res.ok) {
      setCount(countContribution());
      setPhase('sent');
      return;
    }
    if (res.reason === 'rate-limited') {
      setPhase('edit');
      setErrors(['Şu an çok fazla geri bildirim geliyor; bir dakika sonra tekrar dene.']);
      return;
    }
    // Not configured, network down or rejected: never lose the user's words.
    setNote(res.reason === 'not-configured' ? 'Geri bildirim sunucusu bu sürümde henüz bağlı değil.' : 'Gönderilemedi (bağlantı ya da sunucu hatası).');
    setPhase('offline');
  };

  if (phase === 'sent') {
    return (
      <div className="feedback">
        <h3>Teşekkürler! 🙌</h3>
        <p>Geri bildirimin ekibe ulaştı. Erken erişim sürecine yön veren şey tam olarak bu.</p>
        <p className="feedback-badge">🏅 Beta katkıcı ×{count}</p>
        <div className="btns">
          <button type="button" onClick={() => { setMessage(''); setPhase('edit'); }}>Bir tane daha</button>
          {onClose && <button type="button" className="primary" onClick={onClose}>Kapat</button>}
        </div>
      </div>
    );
  }

  if (phase === 'offline') {
    const text = feedbackText(build());
    return (
      <div className="feedback">
        <h3>Geri bildirimin hazır</h3>
        <p className="muted">{note} Metni kopyalayıp ekibe ilet ya da dosya olarak indir; hiçbir şey kaybolmadı.</p>
        <textarea readOnly value={text} rows={8} aria-label="Geri bildirim metni" />
        <div className="btns">
          <button type="button" onClick={() => void navigator.clipboard?.writeText(text)}>Kopyala</button>
          <button type="button" onClick={() => downloadBlob(new Blob([JSON.stringify(build(), null, 2)], { type: 'application/json' }), 'geri-bildirim.json')}>İndir (.json)</button>
          <button type="button" onClick={() => setPhase('edit')}>Düzenle</button>
          {onClose && <button type="button" className="primary" onClick={onClose}>Kapat</button>}
        </div>
      </div>
    );
  }

  return (
    <form
      className="feedback"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <div className="feedback-head">
        <h3>Geri bildirim</h3>
        {count > 0 && <span className="feedback-badge" title="Bu tarayıcıdan gönderdiğin geri bildirimler">🏅 ×{count}</span>}
      </div>
      <div className="seg" role="radiogroup" aria-label="Tür">
        {(Object.keys(KIND_LABEL) as FeedbackKind[]).map((k) => (
          <button key={k} type="button" role="radio" aria-checked={kind === k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>
            {KIND_LABEL[k]}
          </button>
        ))}
      </div>
      <label className="text">
        <span>{kind === 'bug' ? 'Ne oldu? Ne bekliyordun?' : kind === 'idea' ? 'Ne olsun istersin?' : kind === 'question' ? 'Sorun' : 'Ne hoşuna gitti?'}</span>
        <textarea value={message} maxLength={LIMITS.message} rows={5} onChange={(e) => setMessage(e.target.value)} required />
        <span className="muted small">{message.length}/{LIMITS.message}</span>
      </label>
      <div className="checks">
        {deviceReport && (
          <label><input type="checkbox" checked={withReport} onChange={(e) => setWithReport(e.target.checked)} /> Cihaz testi raporunu ekle</label>
        )}
        {screenshot && (
          <label><input type="checkbox" checked={withShot} onChange={(e) => setWithShot(e.target.checked)} /> Kamera görünümünün küçük bir görüntüsünü ekle</label>
        )}
      </div>
      <label className="text">
        <span>E-posta (isteğe bağlı)</span>
        <input type="email" value={email} maxLength={LIMITS.email} autoComplete="email" onChange={(e) => setEmail(e.target.value)} placeholder="dönüş istersen" />
      </label>
      {email.trim() && (
        <label className="checks"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> Bu geri bildirim için bana e-postayla dönüş yapılabilir.</label>
      )}
      {errors.length > 0 && (
        <ul className="error small" role="alert">
          {errors.map((e) => <li key={e}>{e}</li>)}
        </ul>
      )}
      <p className="muted small">
        Gönderilenler: mesajın, sürüm, tarayıcı bilgisi ve seçtiklerin. E-posta yalnızca izin verirsen saklanır ve sadece bu geri bildirime dönüş için kullanılır. Ad, konum ya da kişi listesi toplanmaz.
      </p>
      <div className="btns">
        {onClose && <button type="button" onClick={onClose}>Vazgeç</button>}
        <button type="submit" className="primary" disabled={phase === 'sending'}>{phase === 'sending' ? 'Gönderiliyor…' : 'Gönder'}</button>
      </div>
      {!cfg && <p className="muted small">Not: bu sürümde sunucu bağlı değil; gönderince metni kopyalayıp iletebileceksin.</p>}
    </form>
  );
}

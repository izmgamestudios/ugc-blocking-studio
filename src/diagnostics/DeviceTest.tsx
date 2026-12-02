// src/diagnostics/DeviceTest.tsx
// Beta device test UI: quick checks on open, camera + sensor checks on a tap, shareable report.
import { useEffect, useState } from 'react';
import { Brand } from '../components/Brand';
import { downloadBlob } from '../lib/api';
import {
  checkCamera,
  checkGyro,
  makeReport,
  reportText,
  runQuickChecks,
  SKIPPED_INTERACTIVE,
  sortResults,
  type CheckResult,
  type Status,
} from './checks';

const LABEL: Record<Status, string> = { ok: 'Tamam', warn: 'Uyarı', fail: 'Hata', skip: 'Bekliyor' };

export function DeviceTest({ onClose, onSendFeedback }: { onClose?: () => void; onSendFeedback?: (report: string) => void }) {
  const [quick, setQuick] = useState<CheckResult[] | null>(null);
  const [interactive, setInteractive] = useState<CheckResult[]>(SKIPPED_INTERACTIVE);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let alive = true;
    void runQuickChecks().then((r) => alive && setQuick(r));
    return () => {
      alive = false;
    };
  }, []);

  const runInteractive = async () => {
    setBusy(true);
    // Gyro first: iOS only shows its permission prompt while the tap is still "fresh".
    const gyro = await checkGyro();
    const cam = await checkCamera();
    setInteractive([cam, gyro]);
    setBusy(false);
  };

  const results = sortResults([...(quick ?? []), ...interactive]);
  const report = makeReport(results);
  const text = reportText(report);
  const counts = { ok: 0, warn: 0, fail: 0, skip: 0 } as Record<Status, number>;
  for (const r of results) counts[r.status]++;

  return (
    <div className="devtest">
      <header className="devtest-head">
        <Brand compact />
        <strong>Cihaz testi</strong>
        <div className="spacer" />
        {onClose && <button type="button" onClick={onClose}>Kapat</button>}
      </header>
      <p className="muted small">
        Bu cihazda stüdyonun hangi özelliklerinin çalıştığını ölçer. Kişisel veri toplamaz; rapor yalnızca sen kopyalar ya da gönderirsen paylaşılır.
      </p>

      <div className="devtest-summary" role="status">
        {quick ? (
          <>
            <span className="st-ok">{counts.ok} tamam</span>
            <span className="st-warn">{counts.warn} uyarı</span>
            <span className="st-fail">{counts.fail} hata</span>
            {counts.skip > 0 && <span className="muted">{counts.skip} bekliyor</span>}
          </>
        ) : (
          <span className="muted">Test ediliyor… (~10 sn)</span>
        )}
      </div>

      <button type="button" className="primary wide" onClick={() => void runInteractive()} disabled={busy}>
        {busy ? 'Test ediliyor…' : '📷 Kamera ve sensör testi (izin ister)'}
      </button>

      <ul className="devtest-list">
        {results.map((r) => (
          <li key={r.id} className={`devtest-row st-${r.status}`}>
            <span className="devtest-badge">{LABEL[r.status]}</span>
            <span className="devtest-text">
              <strong>{r.feature}</strong>
              <span className="muted small">{r.detail}</span>
            </span>
          </li>
        ))}
      </ul>

      <div className="btns">
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard?.writeText(text).then(() => {
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1500);
            });
          }}
          disabled={!quick}
        >
          {copied ? 'Kopyalandı' : 'Raporu kopyala'}
        </button>
        <button type="button" onClick={() => downloadBlob(new Blob([text], { type: 'text/plain' }), `cihaz-testi-${report.at.slice(0, 10)}.txt`)} disabled={!quick}>
          Raporu indir
        </button>
        {onSendFeedback && (
          <button type="button" className="primary" onClick={() => onSendFeedback(text)} disabled={!quick}>
            Geri bildirimle gönder
          </button>
        )}
      </div>
    </div>
  );
}

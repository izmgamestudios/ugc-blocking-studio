// src/diagnostics/checks.test.ts
import { describe, expect, it } from 'vitest';
import { makeReport, reportText, sortResults, type CheckResult } from './checks';
import { pickMime } from '../media/MediaOverlay';

const r = (id: string, status: CheckResult['status']): CheckResult => ({ id, feature: id.toUpperCase(), status, detail: `${id} detail` });

describe('device test report', () => {
  it('puts failures first, keeps run order within a status', () => {
    const out = sortResults([r('a', 'ok'), r('b', 'fail'), r('c', 'warn'), r('d', 'fail'), r('e', 'skip')]);
    expect(out.map((x) => x.id)).toEqual(['b', 'd', 'c', 'e', 'a']);
  });

  it('writes a plain-text report with a summary line', () => {
    const rep = makeReport([r('a', 'ok'), r('b', 'warn'), r('c', 'fail')], new Date('2026-12-02T10:00:00Z'));
    const text = reportText(rep);
    expect(text).toContain('UGC Blocking Studio 1.0.0-beta.1');
    expect(text).toContain('2026-12-02T10:00:00.000Z');
    expect(text).toContain('✕ C: c detail');
    expect(text.trim().split('\n').pop()).toBe('Özet: 1 tamam · 1 uyarı · 1 hata');
  });
});

describe('recording format choice', () => {
  it('prefers a format the browser can also play (Safari: MP4)', () => {
    const safariRecord = (m: string) => m.startsWith('video/mp4') || m === 'video/webm';
    const safariPlay = (m: string) => m === 'video/mp4';
    expect(pickMime(safariRecord, safariPlay)).toBe('video/mp4;codecs=avc1,mp4a');
  });

  it('keeps VP9 WebM where it plays (Chrome)', () => {
    expect(pickMime(() => true, () => true)).toBe('video/webm;codecs=vp9,opus');
  });

  it('falls back to any recordable format, or empty', () => {
    expect(pickMime((m) => m === 'video/webm', () => false)).toBe('video/webm');
    expect(pickMime(() => false, () => true)).toBe('');
  });
});

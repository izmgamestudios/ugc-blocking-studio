// src/feedback/feedback.ts
// Beta feedback: validated payload → Supabase REST insert (no SDK). Table + RLS:
// supabase/migrations/20261202120000_beta_feedback.sql (anon can insert, never read).
import { APP_VERSION } from '../version';

export type FeedbackKind = 'bug' | 'idea' | 'question' | 'praise';
export type FeedbackPage = 'studio' | 'phone' | 'test';

export const KIND_LABEL: Record<FeedbackKind, string> = { bug: 'Hata', idea: 'Öneri', question: 'Soru', praise: 'Beğendim' };

export const LIMITS = { message: 2000, email: 254, report: 8000, screenshot: 400_000, userAgent: 400 } as const;

export interface FeedbackInput {
  kind: FeedbackKind;
  message: string;
  email?: string;
  consentContact: boolean;
  page: FeedbackPage;
  deviceReport?: string;
  screenshot?: string;
}

/** Row shape of public.beta_feedback (snake_case, matches the migration's constraints). */
export interface FeedbackRow {
  kind: FeedbackKind;
  message: string;
  contact_email: string | null;
  consent_contact: boolean;
  app_version: string;
  page: FeedbackPage;
  device_report: string | null;
  screenshot: string | null;
  user_agent: string | null;
  viewport: string | null;
}

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Mirrors the database checks so users see problems before sending. Returns error messages. */
export function validate(input: FeedbackInput): string[] {
  const errs: string[] = [];
  const msg = input.message.trim();
  if (msg.length < 3) errs.push('Birkaç kelimeyle ne olduğunu yaz.');
  if (msg.length > LIMITS.message) errs.push(`Mesaj en fazla ${LIMITS.message} karakter olabilir.`);
  const email = input.email?.trim();
  if (email) {
    if (!EMAIL.test(email) || email.length > LIMITS.email) errs.push('E-posta adresi geçersiz görünüyor.');
    if (!input.consentContact) errs.push('E-postanı bırakıyorsan sana dönüş yapılmasına izin ver ya da e-postayı sil.');
  }
  if (input.screenshot && (!input.screenshot.startsWith('data:image/jpeg;base64,') || input.screenshot.length > LIMITS.screenshot)) {
    errs.push('Ekran görüntüsü çok büyük; eklemeden gönder.');
  }
  return errs;
}

export function toRow(input: FeedbackInput, env: { userAgent?: string; viewport?: string } = {}): FeedbackRow {
  const email = input.email?.trim() || null;
  return {
    kind: input.kind,
    message: input.message.trim().slice(0, LIMITS.message),
    contact_email: email && input.consentContact ? email : null,
    consent_contact: !!email && input.consentContact,
    app_version: APP_VERSION.slice(0, 40),
    page: input.page,
    device_report: input.deviceReport ? input.deviceReport.slice(0, LIMITS.report) : null,
    screenshot: input.screenshot ?? null,
    user_agent: env.userAgent ? env.userAgent.slice(0, LIMITS.userAgent) : null,
    viewport: env.viewport ? env.viewport.slice(0, 40) : null,
  };
}

export interface FeedbackConfig {
  url: string;
  anonKey: string;
}

/** Supabase project from build-time env (public by design: RLS protects the table). */
export function feedbackConfig(env: Record<string, string | undefined> = import.meta.env): FeedbackConfig | null {
  const url = env.VITE_SUPABASE_URL?.trim();
  const anonKey = env.VITE_SUPABASE_ANON_KEY?.trim();
  if (!url || !anonKey || !/^https:\/\/[a-z0-9-]+\.supabase\.(co|in)$/i.test(url.replace(/\/+$/, ''))) return null;
  return { url: url.replace(/\/+$/, ''), anonKey };
}

export type SendResult = { ok: true } | { ok: false; reason: 'not-configured' | 'rate-limited' | 'rejected' | 'network'; detail?: string };

export async function sendFeedback(row: FeedbackRow, cfg: FeedbackConfig | null, fetchImpl: typeof fetch = fetch): Promise<SendResult> {
  if (!cfg) return { ok: false, reason: 'not-configured' };
  try {
    const res = await fetchImpl(`${cfg.url}/rest/v1/beta_feedback`, {
      method: 'POST',
      headers: {
        apikey: cfg.anonKey,
        Authorization: `Bearer ${cfg.anonKey}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify(row),
    });
    if (res.ok) return { ok: true };
    const body = await res.text().catch(() => '');
    if (body.includes('Too many feedback')) return { ok: false, reason: 'rate-limited' };
    return { ok: false, reason: 'rejected', detail: `HTTP ${res.status}` };
  } catch {
    return { ok: false, reason: 'network' };
  }
}

/** Plain-text copy of a submission, for the offline fallback. */
export function feedbackText(row: FeedbackRow): string {
  return [
    `[${KIND_LABEL[row.kind]}] UGC Blocking Studio ${row.app_version} · ${row.page}`,
    row.message,
    row.contact_email ? `İletişim: ${row.contact_email}` : '',
    row.user_agent ?? '',
    row.device_report ? `\n${row.device_report}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

const COUNT_KEY = 'ugc-blocking-studio:feedback-count';

/** How many times this browser sent feedback (shown as a small thank-you badge). */
export function contributions(): number {
  try {
    return Number(localStorage.getItem(COUNT_KEY) ?? 0) || 0;
  } catch {
    return 0;
  }
}

export function countContribution(): number {
  const n = contributions() + 1;
  try {
    localStorage.setItem(COUNT_KEY, String(n));
  } catch {
    /* badge only; nothing to lose */
  }
  return n;
}

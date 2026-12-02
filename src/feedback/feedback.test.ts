// src/feedback/feedback.test.ts
import { describe, expect, it, vi } from 'vitest';
import { feedbackConfig, sendFeedback, toRow, validate, type FeedbackInput } from './feedback';
import sql from '../../supabase/migrations/20261202120000_beta_feedback.sql?raw';

const base: FeedbackInput = { kind: 'bug', message: 'Jiroskop iPhone’da tersine dönüyor', consentContact: false, page: 'phone' };
const cfg = { url: 'https://abcd1234.supabase.co', anonKey: 'anon-key' };

describe('feedback validation', () => {
  it('accepts a minimal report', () => {
    expect(validate(base)).toEqual([]);
  });

  it('requires a message and consent for an e-mail', () => {
    expect(validate({ ...base, message: ' a ' })).toHaveLength(1);
    expect(validate({ ...base, email: 'a@b.co' })[0]).toContain('izin');
    expect(validate({ ...base, email: 'not-an-email', consentContact: true })[0]).toContain('geçersiz');
  });

  it('drops the e-mail without consent and trims long fields', () => {
    const row = toRow({ ...base, email: 'a@b.co', deviceReport: 'x'.repeat(9000) }, { userAgent: 'UA', viewport: '390×844@3' });
    expect(row.contact_email).toBeNull();
    expect(row.consent_contact).toBe(false);
    expect(row.device_report).toHaveLength(8000);
    expect(row.app_version).toBe('1.0.0-beta.1');
  });
});

describe('Supabase config', () => {
  it('needs a real supabase https URL and a key', () => {
    expect(feedbackConfig({})).toBeNull();
    expect(feedbackConfig({ VITE_SUPABASE_URL: 'http://evil.example', VITE_SUPABASE_ANON_KEY: 'k' })).toBeNull();
    expect(feedbackConfig({ VITE_SUPABASE_URL: 'https://abcd1234.supabase.co/', VITE_SUPABASE_ANON_KEY: 'k' })).toEqual({ url: 'https://abcd1234.supabase.co', anonKey: 'k' });
  });
});

describe('sending', () => {
  it('posts one row to the REST endpoint with the anon key, asking for no response body', async () => {
    const f = vi.fn().mockResolvedValue(new Response(null, { status: 201 }));
    const res = await sendFeedback(toRow(base), cfg, f as unknown as typeof fetch);
    expect(res).toEqual({ ok: true });
    const [url, init] = f.mock.calls[0];
    expect(url).toBe('https://abcd1234.supabase.co/rest/v1/beta_feedback');
    expect(init.headers.apikey).toBe('anon-key');
    expect(init.headers.Prefer).toBe('return=minimal');
    expect(JSON.parse(init.body).kind).toBe('bug');
  });

  it('reports rate limiting, rejection, network errors and missing config', async () => {
    const limited = vi.fn().mockResolvedValue(new Response('{"message":"Too many feedback submissions"}', { status: 400 }));
    expect(await sendFeedback(toRow(base), cfg, limited as unknown as typeof fetch)).toEqual({ ok: false, reason: 'rate-limited' });
    const rejected = vi.fn().mockResolvedValue(new Response('{}', { status: 401 }));
    expect((await sendFeedback(toRow(base), cfg, rejected as unknown as typeof fetch)).ok).toBe(false);
    const down = vi.fn().mockRejectedValue(new TypeError('fetch failed'));
    expect(await sendFeedback(toRow(base), cfg, down as unknown as typeof fetch)).toEqual({ ok: false, reason: 'network' });
    expect(await sendFeedback(toRow(base), null)).toEqual({ ok: false, reason: 'not-configured' });
  });
});

describe('migration security', () => {
  it('enables RLS, grants anon insert only and defines no read policy', () => {
    expect(sql).toMatch(/enable row level security/);
    expect(sql).toMatch(/revoke all on public\.beta_feedback from anon, authenticated/);
    expect(sql).toMatch(/grant insert on public\.beta_feedback to anon, authenticated/);
    expect(sql).not.toMatch(/for select/i);
    expect(sql).not.toMatch(/grant (select|update|delete)/i);
    expect(sql).toMatch(/email_needs_consent/);
  });
});

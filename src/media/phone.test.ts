// src/media/phone.test.ts
import { describe, expect, it } from 'vitest';
import { newPeerId, parsePhoneHash, phoneUrl, PEER_PREFIX } from './phone';

describe('phone QR link', () => {
  it('creates unguessable, prefixed peer ids', () => {
    const a = newPeerId();
    expect(a.startsWith(PEER_PREFIX)).toBe(true);
    expect(a.length).toBeGreaterThanOrEqual(PEER_PREFIX.length + 32);
    expect(newPeerId()).not.toBe(a);
  });

  it('builds a phone-mode link on the same page, dropping query and old hash', () => {
    const url = phoneUrl('ugcbs-abc123def456', 'https://example.org/ugc-blocking-studio/?x=1#old');
    expect(url).toBe('https://example.org/ugc-blocking-studio/#phone=ugcbs-abc123def456');
  });

  it('accepts only well-formed studio ids from the hash', () => {
    expect(parsePhoneHash('#phone=ugcbs-abc123def456')).toBe('ugcbs-abc123def456');
    expect(parsePhoneHash('#phone=someone-else-123456')).toBeNull();
    expect(parsePhoneHash('#phone=ugcbs-<script>')).toBeNull();
    expect(parsePhoneHash('')).toBeNull();
  });
});

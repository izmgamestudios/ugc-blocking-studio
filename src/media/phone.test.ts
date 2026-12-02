// src/media/phone.test.ts
import { describe, expect, it } from 'vitest';
import { newPeerId, parsePhoneHash, peerOptions, phoneUrl, PEER_PREFIX } from './phone';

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

describe('signaling server config', () => {
  it('uses the public PeerJS server by default', () => {
    expect(peerOptions({})).toEqual({ debug: 0 });
  });

  it('switches to a self-hosted server from VITE_PEER_* variables', () => {
    expect(peerOptions({ VITE_PEER_HOST: 'peer.example.org', VITE_PEER_PATH: '/signal' })).toEqual({
      debug: 0,
      host: 'peer.example.org',
      port: 443,
      path: '/signal',
      secure: true,
    });
    expect(peerOptions({ VITE_PEER_HOST: '127.0.0.1', VITE_PEER_PORT: '9000', VITE_PEER_SECURE: 'false' }).secure).toBe(false);
  });

  it('treats empty CI variables as unset', () => {
    expect(peerOptions({ VITE_PEER_HOST: '', VITE_PEER_PORT: '' })).toEqual({ debug: 0 });
    expect(peerOptions({ VITE_PEER_HOST: 'peer.example.org', VITE_PEER_PORT: '', VITE_PEER_PATH: '', VITE_PEER_SECURE: '' })).toEqual({
      debug: 0,
      host: 'peer.example.org',
      port: 443,
      path: '/',
      secure: true,
    });
  });
});


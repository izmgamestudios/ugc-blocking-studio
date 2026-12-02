// src/version.test.ts
import { describe, expect, it } from 'vitest';
import { APP_VERSION, releaseLabel } from './version';

describe('release label', () => {
  it('ships v1.0 beta', () => {
    expect(APP_VERSION).toBe('1.0.0-beta.1');
    expect(releaseLabel()).toEqual({ short: 'v1.0', channel: 'Beta' });
  });

  it('handles stable and odd versions', () => {
    expect(releaseLabel('1.2.3')).toEqual({ short: 'v1.2', channel: null });
    expect(releaseLabel('nightly')).toEqual({ short: 'vnightly', channel: null });
  });
});

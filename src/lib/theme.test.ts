// src/lib/theme.test.ts
import { describe, expect, it } from 'vitest';
import { CLIP_COLORS } from './theme';

const luminance = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const contrastWithWhite = (hex: string) => 1.05 / (luminance(hex) + 0.05);

describe('timeline lane colors', () => {
  it('keep white clip labels at WCAG AA (≥ 4.5:1)', () => {
    for (const c of CLIP_COLORS) expect(contrastWithWhite(c), c).toBeGreaterThanOrEqual(4.5);
  });
});

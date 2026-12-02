// src/styles.test.ts
// Guards the :root token block in src/styles.css: every token resolves to a value.
import { describe, expect, it } from 'vitest';
import css from './styles.css?raw';

const root = css.slice(css.indexOf(':root {'), css.indexOf('}', css.indexOf(':root {')));
const defs = new Map([...root.matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));

describe('styles.css design tokens', () => {
  it('defines the core design-system tokens', () => {
    for (const t of ['surface-000', 'surface-100', 'surface-200', 'surface-hover', 'surface-inset', 'line', 'line-strong', 'ink', 'ink-muted', 'accent', 'accent-hover', 'accent-soft', 'accent-ink', 'on-accent', 'keyframe', 'danger', 'playhead']) {
      expect(defs.has(t), t).toBe(true);
    }
  });

  it('has no token that references itself or an undefined token (CSS would drop it)', () => {
    const resolve = (name: string, seen: string[] = []): boolean => {
      if (seen.includes(name)) return false;
      const v = defs.get(name);
      if (v === undefined) return false;
      const ref = /^var\(--([a-z0-9-]+)\)$/.exec(v);
      return ref ? resolve(ref[1], [...seen, name]) : true;
    };
    for (const name of defs.keys()) expect(resolve(name), `--${name}: ${defs.get(name)}`).toBe(true);
  });

  it('every var() used in the stylesheet is defined in :root', () => {
    const used = new Set([...css.matchAll(/var\(--([a-z0-9-]+)\)/g)].map((m) => m[1]));
    for (const u of used) expect(defs.has(u), `--${u}`).toBe(true);
  });
});

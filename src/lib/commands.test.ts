// src/lib/commands.test.ts
import { describe, expect, it } from 'vitest';
import { COMMANDS, MENUS, searchCommands } from './commands';
import { matches, parseShortcut, type KeyLike } from './shortcuts';

const ev = (key: string, mods: Partial<KeyLike> = {}): KeyLike => ({
  key,
  code: mods.code ?? (key.length === 1 ? `Key${key.toUpperCase()}` : key),
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  altKey: false,
  ...mods,
});

describe('shortcut parsing and matching', () => {
  it('parses modifiers and aliases', () => {
    expect(parseShortcut('Shift+A')).toEqual({ ctrl: false, shift: true, alt: false, key: 'a' });
    expect(parseShortcut('Ctrl+Space').key).toBe(' ');
    expect(parseShortcut('Numpad7').key).toBe('Numpad7');
    expect(() => parseShortcut('Hyper+A')).toThrow();
  });

  it('matches letters regardless of Shift case and treats Cmd as Ctrl', () => {
    expect(matches(ev('A', { shiftKey: true }), parseShortcut('Shift+A'))).toBe(true);
    expect(matches(ev('a'), parseShortcut('Shift+A'))).toBe(false);
    expect(matches(ev('z', { metaKey: true }), parseShortcut('Ctrl+Z'))).toBe(true);
    expect(matches(ev('z', { ctrlKey: true, shiftKey: true }), parseShortcut('Ctrl+Z'))).toBe(false);
  });

  it('matches Alt+letter by physical key (macOS Option changes e.key)', () => {
    expect(matches(ev('Ω', { altKey: true, code: 'KeyZ' }), parseShortcut('Alt+Z'))).toBe(true);
  });

  it('matches numpad keys by code only', () => {
    expect(matches(ev('7', { code: 'Numpad7' }), parseShortcut('Numpad7'))).toBe(true);
    expect(matches(ev('7', { code: 'Digit7' }), parseShortcut('Numpad7'))).toBe(false);
  });
});

describe('command registry', () => {
  it('has unique ids and only known menus', () => {
    const ids = COMMANDS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    const menus = new Set(MENUS.map((m) => m.id));
    for (const c of COMMANDS) expect(menus.has(c.menu), c.id).toBe(true);
  });

  it('never binds one key combo to two commands', () => {
    const seen = new Map<string, string>();
    for (const c of COMMANDS) {
      for (const k of c.keys ?? []) {
        const p = parseShortcut(k);
        const sig = `${p.ctrl}|${p.shift}|${p.alt}|${p.key}`;
        expect(seen.get(sig), `${k} on ${c.id} and ${seen.get(sig)}`).toBeUndefined();
        seen.set(sig, c.id);
      }
    }
  });

  it('keeps the Blender core shortcuts', () => {
    const keyOf = (id: string) => COMMANDS.find((c) => c.id === id)?.keys ?? [];
    expect(keyOf('add.menu')).toContain('Shift+A');
    expect(keyOf('edit.search')).toContain('F3');
    expect(keyOf('obj.move')).toContain('G');
    expect(keyOf('edit.delete')).toContain('X');
    expect(keyOf('view.toolShelf')).toContain('T');
    expect(keyOf('view.sidebar')).toContain('N');
    expect(keyOf('view.maximize')).toContain('Ctrl+Space');
    expect(keyOf('render.png')).toContain('F12');
  });

  it('searches Turkish labels case-insensitively, all words required', () => {
    expect(searchCommands('KAMERA').some((c) => c.id === 'add.camera')).toBe(true);
    expect(searchCommands('işık key').map((c) => c.id)).toContain('add.key');
    expect(searchCommands('isik key').map((c) => c.id)).toContain('add.key');
    expect(searchCommands('çoğalt').map((c) => c.id)).toContain('edit.duplicate');
    expect(searchCommands('zzzz')).toHaveLength(0);
  });
});

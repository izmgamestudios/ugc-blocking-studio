// src/lib/shortcuts.ts
// Blender-style shortcut strings ("Shift+A", "Ctrl+Space", "Numpad7") → parse, match, format.

export interface Combo {
  ctrl: boolean;
  shift: boolean;
  alt: boolean;
  /** Lowercased KeyboardEvent.key, or a KeyboardEvent.code when it starts with "Numpad". */
  key: string;
}

/** The subset of KeyboardEvent the matcher reads (keeps it testable without a DOM). */
export interface KeyLike {
  key: string;
  code: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}

const KEY_ALIASES: Record<string, string> = {
  space: ' ',
  esc: 'escape',
  del: 'delete',
  left: 'arrowleft',
  right: 'arrowright',
  up: 'arrowup',
  down: 'arrowdown',
  pgup: 'pageup',
  pgdn: 'pagedown',
};

export function parseShortcut(s: string): Combo {
  const parts = s.split('+').map((p) => p.trim()).filter(Boolean);
  if (!parts.length) throw new Error(`Empty shortcut "${s}"`);
  const raw = parts[parts.length - 1];
  const mods = parts.slice(0, -1).map((m) => m.toLowerCase());
  for (const m of mods) {
    if (m !== 'ctrl' && m !== 'shift' && m !== 'alt') throw new Error(`Unknown modifier "${m}" in "${s}"`);
  }
  const lower = raw.toLowerCase();
  const key = raw.startsWith('Numpad') ? raw : (KEY_ALIASES[lower] ?? lower);
  return { ctrl: mods.includes('ctrl'), shift: mods.includes('shift'), alt: mods.includes('alt'), key };
}

/** Letters are matched on the physical key's character, ignoring Shift's case change. */
export function matches(e: KeyLike, combo: Combo): boolean {
  const ctrl = e.ctrlKey || e.metaKey;
  if (ctrl !== combo.ctrl || e.shiftKey !== combo.shift || e.altKey !== combo.alt) return false;
  if (combo.key.startsWith('Numpad')) return e.code === combo.key;
  // Alt (Option on macOS) changes e.key to a symbol, so fall back to the physical letter.
  if (combo.alt && /^[a-z]$/.test(combo.key)) return e.code === `Key${combo.key.toUpperCase()}`;
  return e.key.toLowerCase() === combo.key;
}

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

const PRETTY: Record<string, string> = {
  ' ': 'Space',
  escape: 'Esc',
  delete: 'Del',
  backspace: '⌫',
  arrowleft: '←',
  arrowright: '→',
  arrowup: '↑',
  arrowdown: '↓',
  pageup: 'PgUp',
  pagedown: 'PgDn',
  home: 'Home',
};

export function formatShortcut(s: string): string {
  const c = parseShortcut(s);
  const key = c.key.startsWith('Numpad')
    ? `Num ${c.key.slice(6)}`
    : (PRETTY[c.key] ?? (c.key.length === 1 ? c.key.toUpperCase() : c.key.toUpperCase()));
  const mods = [c.ctrl && (isMac ? '⌘' : 'Ctrl'), c.alt && (isMac ? '⌥' : 'Alt'), c.shift && 'Shift'].filter(Boolean);
  return [...mods, key].join(isMac ? '' : '+');
}

/** True when keystrokes should go to a text field instead of the editor. */
export function isTypingTarget(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null;
  if (!el || typeof el.tagName !== 'string') return false;
  if (el.isContentEditable) return true;
  if (el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return true;
  if (el.tagName !== 'INPUT') return false;
  const type = (el as HTMLInputElement).type;
  return !['checkbox', 'radio', 'range', 'button', 'submit', 'color', 'file'].includes(type);
}

// src/components/ToolShelf.tsx
// Blender-style vertical tool shelf (toggle with T). Icons are 18px stroke glyphs in currentColor.
import type { ReactNode } from 'react';
import { useStore } from '../store';
import { COMMAND_MAP, runCommand } from '../lib/commands';
import { formatShortcut } from '../lib/shortcuts';

const I = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);

const ICONS: Record<string, ReactNode> = {
  'obj.select': <I><path d="M5 3l13 8-6 1.5L9 19z" /></I>,
  'obj.move': <I><path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3" /></I>,
  'obj.rotate': <I><path d="M20 12a8 8 0 1 1-2.3-5.7" /><path d="M20 4v5h-5" /></I>,
  'obj.scale': <I><rect x="4" y="10" width="10" height="10" /><path d="M10 4h10v10M14 10l6-6" /></I>,
  'add.room': <I><rect x="3" y="5" width="18" height="14" strokeDasharray="3 2" /><path d="M3 5l4 4" /></I>,
  'add.camera': <I><rect x="3" y="7" width="13" height="10" rx="1.5" /><path d="M16 10l5-3v10l-5-3" /></I>,
  'add.key': <I><circle cx="12" cy="12" r="4" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2" /></I>,
  'add.practical': <I><path d="M8 3h8l3 8H5z" /><path d="M12 11v8M8 21h8" /></I>,
  'add.person': <I><circle cx="12" cy="6" r="3" /><path d="M6 21v-5a6 6 0 0 1 12 0v5" /></I>,
  'add.box': <I><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" /><path d="M4 7.5l8 4.5 8-4.5M12 12v9" /></I>,
};

const GROUPS: string[][] = [
  ['obj.select', 'obj.move', 'obj.rotate', 'obj.scale'],
  ['add.room', 'add.box', 'add.person'],
  ['add.camera', 'add.key', 'add.practical'],
];

export function ToolShelf() {
  const mode = useStore((s) => s.transformMode);
  const tool = useStore((s) => s.tool);
  const active = (id: string) =>
    (id === 'obj.select' && tool === 'select') ||
    (id === 'add.room' && tool === 'room') ||
    (id === 'obj.move' && mode === 'translate') ||
    (id === 'obj.rotate' && mode === 'rotate') ||
    (id === 'obj.scale' && mode === 'scale');

  return (
    <nav className="tool-shelf" aria-label="Araç rafı">
      {GROUPS.map((g, gi) => (
        <div key={gi} className="tool-group">
          {g.map((id) => {
            const c = COMMAND_MAP[id];
            const key = c.keys?.[0] ? ` (${formatShortcut(c.keys[0])})` : '';
            return (
              <button
                key={id}
                type="button"
                className={`tool-btn ${active(id) ? 'on' : ''}`}
                aria-pressed={id.startsWith('obj.') || id === 'add.room' ? active(id) : undefined}
                aria-label={c.label + key}
                title={c.label + key}
                onClick={() => runCommand(id)}
              >
                {ICONS[id]}
              </button>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

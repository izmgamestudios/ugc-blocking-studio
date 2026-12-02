// src/components/AddMenu.tsx
// Shift+A add menu, opened at the pointer like Blender's.
import { useEffect, useRef } from 'react';
import { useUi } from '../ui';
import { COMMANDS } from '../lib/commands';
import { MenuItems } from './MenuBar';

const MENU_W = 240;
const MENU_H = 360;

export function AddMenu() {
  const at = useUi((s) => s.addMenuAt);
  const ref = useRef<HTMLDivElement>(null);
  const close = () => useUi.getState().closeAddMenu();

  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('[role^="menuitem"]:not([disabled])')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); close(); return; }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      const items = [...(ref.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]:not([disabled])') ?? [])];
      const i = items.indexOf(document.activeElement as HTMLElement);
      items[e.key === 'ArrowDown' ? (i + 1) % items.length : (i - 1 + items.length) % items.length]?.focus();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  if (!at) return null;
  const x = Math.max(8, Math.min(at.x, window.innerWidth - MENU_W - 8));
  const y = Math.max(8, Math.min(at.y, window.innerHeight - MENU_H - 8));
  const items = COMMANDS.filter((c) => c.menu === 'add' && c.id !== 'add.menu');

  return (
    <div className="overlay clear" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div ref={ref} className="menu-pop floating" role="menu" aria-label="Ekle" style={{ left: x, top: y, width: MENU_W }}>
        <div className="menu-head">Ekle</div>
        <MenuItems
          commands={items}
          onRun={(c) => {
            close();
            c.run();
          }}
        />
      </div>
    </div>
  );
}

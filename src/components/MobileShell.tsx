// src/components/MobileShell.tsx
// Phone layout: compact header, one pane at a time, bottom navigation, ☰ menu sheet, + add button.
import { useState, type ReactNode } from 'react';
import { useStore } from '../store';
import { useUi, type MobilePane } from '../ui';
import { COMMANDS, MENUS, runCommand, type MenuId } from '../lib/commands';
import { Brand } from './Brand';
import { MenuItems } from './MenuBar';
import { Plan2D } from './Plan2D';
import { Viewport3D } from './Viewport3D';
import { CameraView } from './CameraView';
import { Inspector } from './Inspector';
import { LeftPanel } from './LeftPanel';
import { MediaPanel } from '../media/MediaPanel';

const TABS: { id: MobilePane; label: string; icon: ReactNode }[] = [
  { id: 'plan', label: 'Plan', icon: <path d="M3 4h18v16H3zM3 12h9M12 4v16" /> },
  { id: '3d', label: '3D', icon: <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9" /> },
  { id: 'camera', label: 'Kamera', icon: <><rect x="3" y="7" width="13" height="10" rx="1.5" /><path d="M16 10l5-3v10l-5-3" /></> },
  { id: 'timeline', label: 'Timeline', icon: <path d="M3 6h18M3 12h12M3 18h16M8 3v6M15 9v6M11 15v6" /> },
  { id: 'library', label: 'Kütüphane', icon: <><rect x="4" y="4" width="7" height="7" rx="1" /><rect x="13" y="4" width="7" height="7" rx="1" /><rect x="4" y="13" width="7" height="7" rx="1" /><rect x="13" y="13" width="7" height="7" rx="1" /></> },
];

const Icon = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);

export function MobileShell({ timeline }: { timeline: ReactNode }) {
  const pane = useUi((s) => s.mobilePane);
  const sideTab = useUi((s) => s.sideTab);
  const menuSheet = useUi((s) => s.menuSheet);
  const name = useStore((s) => s.scene.name);
  const canUndo = useStore((s) => s.past.length > 0);
  const ui = useUi.getState();

  return (
    <div className="m-app">
      <header className="m-head">
        <Brand compact />
        <span className="m-scene" title={name}>{name}</span>
        <button type="button" className="m-icon" aria-label="Geri al" disabled={!canUndo} onClick={() => runCommand('edit.undo')}>↶</button>
        <button type="button" className="m-icon" aria-label="Komut ara" onClick={() => runCommand('edit.search')}>⌕</button>
        <button type="button" className="m-icon" aria-label="Menü" aria-expanded={menuSheet} onClick={() => ui.setMenuSheet(!menuSheet)}>☰</button>
      </header>

      <main className="m-main" data-pane={pane}>
        {pane === 'plan' && (
          <section className="pane m-pane" aria-label="2D plan">
            <Plan2D />
          </section>
        )}
        {pane === '3d' && (
          <section className="pane m-pane" aria-label="3D görünüm">
            <div className="pane-body">
              <Viewport3D />
            </div>
          </section>
        )}
        {pane === 'camera' && (
          <aside className="side m-side" aria-label="Kamera ve özellikler">
            <CameraView />
            <div className="seg side-tabs" role="tablist" aria-label="Yan panel">
              <button type="button" role="tab" aria-selected={sideTab === 'props'} className={sideTab === 'props' ? 'on' : ''} onClick={() => ui.setSideTab('props')}>Özellikler</button>
              <button type="button" role="tab" aria-selected={sideTab === 'media'} className={sideTab === 'media' ? 'on' : ''} onClick={() => ui.setSideTab('media')}>Medya</button>
            </div>
            {sideTab === 'props' ? <Inspector /> : <MediaPanel />}
          </aside>
        )}
        {pane === 'timeline' && <div className="m-timeline">{timeline}</div>}
        {pane === 'library' && <LeftPanel />}
      </main>

      {(pane === 'plan' || pane === '3d') && (
        <button
          type="button"
          className="m-fab"
          aria-label="Ekle"
          onClick={() => ui.openAddMenu({ x: 0, y: window.innerHeight })}
        >
          +
        </button>
      )}

      <nav className="m-tabs" role="tablist" aria-label="Görünüm">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={pane === t.id} className={`m-tab ${pane === t.id ? 'on' : ''}`} onClick={() => ui.setMobilePane(t.id)}>
            <Icon>{t.icon}</Icon>
            <span>{t.label}</span>
          </button>
        ))}
      </nav>

      {menuSheet && <MenuSheet />}
    </div>
  );
}

/** All desktop menus as an accordion bottom sheet (same command registry). */
function MenuSheet() {
  const [open, setOpen] = useState<MenuId | null>('file');
  const close = () => useUi.getState().setMenuSheet(false);
  return (
    <div className="m-sheet-backdrop" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="m-sheet" role="dialog" aria-modal="true" aria-label="Menü">
        <div className="m-sheet-head">
          <strong>Menü</strong>
          <button type="button" className="m-icon" aria-label="Kapat" onClick={close}>✕</button>
        </div>
        <div className="m-sheet-body">
          {MENUS.map((m) => {
            const cmds = COMMANDS.filter((c) => c.menu === m.id && !c.hidden);
            const expanded = open === m.id;
            return (
              <section key={m.id} className="m-menu">
                <button type="button" className="m-menu-head" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : m.id)}>
                  <span>{m.label}</span>
                  <span aria-hidden="true">{expanded ? '−' : '+'}</span>
                </button>
                {expanded && (
                  <div className="m-menu-items" role="menu" aria-label={m.label}>
                    <MenuItems
                      commands={cmds}
                      onRun={(c) => {
                        close();
                        c.run();
                      }}
                    />
                  </div>
                )}
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// src/components/MenuBar.tsx
// Blender-style top bar: app menus with shortcut hints, workspace tabs, scene name.
import { Fragment, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { useStore } from '../store';
import { useUi, WORKSPACES } from '../ui';
import { apiAvailable, type SceneMeta } from '../lib/api';
import { COMMANDS, isEnabled, MENUS, type Command, type MenuId } from '../lib/commands';
import { importCmrtdz, importFile, openRemote, remoteScenes } from '../lib/fileActions';
import { formatShortcut } from '../lib/shortcuts';

export function MenuBar() {
  const name = useStore((s) => s.scene.name);
  const workspace = useUi((s) => s.workspace);
  const online = useUi((s) => s.online);
  const [open, setOpen] = useState<MenuId | null>(null);
  const [remote, setRemote] = useState<SceneMeta[]>([]);
  const barRef = useRef<HTMLDivElement>(null);
  // Re-render menu items (enabled / checked) whenever either store changes while a menu is open.
  useStore((s) => (open ? s : null));
  useUi((s) => (open ? s : null));

  useEffect(() => {
    void apiAvailable().then((v) => useUi.getState().setOnline(v));
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!barRef.current?.contains(e.target as Node)) setOpen(null);
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [open]);

  useEffect(() => {
    if (open === 'file' && online) void remoteScenes().then(setRemote);
  }, [open, online]);

  const focusMenu = (id: MenuId) => {
    setOpen(id);
    requestAnimationFrame(() => barRef.current?.querySelector<HTMLElement>(`[data-menu="${id}"] [role^="menuitem"]:not([disabled])`)?.focus());
  };

  const onBarKey = (e: ReactKeyboardEvent) => {
    if (!open) return;
    const i = MENUS.findIndex((m) => m.id === open);
    if (e.key === 'ArrowRight') { e.preventDefault(); focusMenu(MENUS[(i + 1) % MENUS.length].id); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); focusMenu(MENUS[(i - 1 + MENUS.length) % MENUS.length].id); }
    else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setOpen(null);
      barRef.current?.querySelector<HTMLElement>(`[data-menu-button="${open}"]`)?.focus();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const items = [...(barRef.current?.querySelectorAll<HTMLElement>(`[data-menu="${open}"] [role^="menuitem"]:not([disabled])`) ?? [])];
      const at = items.indexOf(document.activeElement as HTMLElement);
      const next = e.key === 'ArrowDown' ? (at + 1) % items.length : (at - 1 + items.length) % items.length;
      items[next]?.focus();
    }
  };

  const run = (c: Command) => {
    setOpen(null);
    c.run();
  };

  return (
    <header className="menubar" onKeyDown={onBarKey}>
      <div className="brand">
        <span className="logo" aria-hidden="true">▣</span>
        <span className="brand-name">UGC Blocking Studio</span>
      </div>
      <nav className="menus" role="menubar" aria-label="Ana menü" ref={barRef}>
        {MENUS.map((m) => (
          <div key={m.id} className="menu">
            <button
              type="button"
              role="menuitem"
              aria-haspopup="menu"
              aria-expanded={open === m.id}
              data-menu-button={m.id}
              className={`menu-button ${open === m.id ? 'on' : ''}`}
              onClick={() => setOpen(open === m.id ? null : m.id)}
              onPointerEnter={() => open && open !== m.id && setOpen(m.id)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  focusMenu(m.id);
                }
              }}
            >
              {m.label}
            </button>
            {open === m.id && (
              <div className="menu-pop" role="menu" aria-label={m.label} data-menu={m.id}>
                <MenuItems commands={COMMANDS.filter((c) => c.menu === m.id && !c.hidden)} onRun={run} />
                {m.id === 'file' && online && remote.length > 0 && (
                  <>
                    <div className="menu-sep" role="separator" />
                    <div className="menu-head">Sunucudan aç</div>
                    {remote.slice(0, 12).map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        role="menuitem"
                        className="menu-item"
                        onClick={() => { setOpen(null); void openRemote(r.id); }}
                      >
                        <span className="menu-check" aria-hidden="true" />
                        <span className="menu-label">{r.name}</span>
                        <span className="menu-key">{new Date(r.updatedAt).toLocaleDateString('tr-TR')}</span>
                      </button>
                    ))}
                  </>
                )}
              </div>
            )}
          </div>
        ))}
      </nav>

      <div className="ws-tabs" role="tablist" aria-label="Workspace">
        {WORKSPACES.map((w) => (
          <button
            key={w.id}
            type="button"
            role="tab"
            aria-selected={workspace === w.id}
            className={`ws-tab ${workspace === w.id ? 'on' : ''}`}
            onClick={() => useUi.getState().setWorkspace(w.id)}
            title="Ctrl+PgUp / Ctrl+PgDn"
          >
            {w.label}
          </button>
        ))}
      </div>

      <div className="spacer" />
      {online === false && (
        <span className="demo-badge" title="Sunucu yok: sahne tarayıcıda otomatik kaydedilir; Dosya → JSON indir / İçe aktar ile taşı.">
          DEMO · sunucusuz
        </span>
      )}
      <input
        className="scene-name"
        value={name}
        aria-label="Sahne adı"
        maxLength={80}
        onChange={(e) => useStore.getState().rename(e.target.value)}
      />
      <input
        id="cmrtdz-import-input"
        type="file"
        accept=".cmrtdz,application/x-cmrtdz,application/gzip"
        hidden
        onChange={(e) => {
          void importCmrtdz(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <input
        id="scene-import-input"
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(e) => {
          void importFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
    </header>
  );
}

/** Menu body: groups separated by rules, check marks for toggles, shortcut on the right. */
export function MenuItems({ commands, onRun }: { commands: Command[]; onRun: (c: Command) => void }) {
  return (
    <>
      {commands.map((c, i) => {
        const sep = i > 0 && c.group !== commands[i - 1].group;
        const checked = c.checked?.();
        const enabled = isEnabled(c);
        return (
          <Fragment key={c.id}>
            {sep && <div className="menu-sep" role="separator" />}
            <button
              type="button"
              role={checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
              aria-checked={checked === undefined ? undefined : checked}
              className="menu-item"
              disabled={!enabled}
              onClick={() => onRun(c)}
            >
              <span className="menu-check" aria-hidden="true">{checked ? '✓' : ''}</span>
              <span className="menu-label">{c.label}</span>
              {c.keys?.[0] && <kbd className="menu-key">{formatShortcut(c.keys[0])}</kbd>}
            </button>
          </Fragment>
        );
      })}
    </>
  );
}

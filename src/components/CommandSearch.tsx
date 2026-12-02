// src/components/CommandSearch.tsx
// F3 operator search (Blender's menu search): type, arrow, Enter.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useUi } from '../ui';
import { isEnabled, MENUS, searchCommands } from '../lib/commands';
import { formatShortcut } from '../lib/shortcuts';

export function CommandSearch() {
  const [q, setQ] = useState('');
  const [at, setAt] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const results = useMemo(() => searchCommands(q).filter(isEnabled).slice(0, 14), [q]);
  const close = () => useUi.getState().setSearchOpen(false);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);
  useEffect(() => setAt(0), [q]);

  const run = (i: number) => {
    const c = results[i];
    if (!c) return;
    close();
    c.run();
  };

  return (
    <div className="overlay" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="search" role="dialog" aria-modal="true" aria-label="Komut ara">
        <input
          ref={inputRef}
          className="search-input"
          value={q}
          placeholder="Komut ara… (ör. kamera, böl, mp4)"
          aria-label="Komut ara"
          aria-controls="search-results"
          aria-activedescendant={results[at] ? `cmd-${results[at].id}` : undefined}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') { e.preventDefault(); close(); }
            else if (e.key === 'ArrowDown') { e.preventDefault(); setAt((a) => Math.min(results.length - 1, a + 1)); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setAt((a) => Math.max(0, a - 1)); }
            else if (e.key === 'Enter') { e.preventDefault(); run(at); }
          }}
        />
        <ul id="search-results" className="search-list" role="listbox">
          {results.map((c, i) => (
            <li
              key={c.id}
              id={`cmd-${c.id}`}
              role="option"
              aria-selected={i === at}
              className={`search-item ${i === at ? 'on' : ''}`}
              onPointerEnter={() => setAt(i)}
              onClick={() => run(i)}
            >
              <span className="search-menu">{MENUS.find((m) => m.id === c.menu)?.label}</span>
              <span className="menu-label">{c.label}</span>
              {c.keys?.[0] && <kbd className="menu-key">{formatShortcut(c.keys[0])}</kbd>}
            </li>
          ))}
          {!results.length && <li className="search-empty">Eşleşen komut yok.</li>}
        </ul>
      </div>
    </div>
  );
}

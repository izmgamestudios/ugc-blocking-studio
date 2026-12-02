// src/components/ShortcutSheet.tsx
// F1: every shortcut, grouped by menu, generated from the command registry.
import { useEffect, useRef } from 'react';
import { useUi } from '../ui';
import { COMMANDS, MENUS } from '../lib/commands';
import { formatShortcut } from '../lib/shortcuts';

const MOUSE: [string, string][] = [
  ['Tekerlek', 'Planda / 3D’de yakınlaştır'],
  ['Sürükle (boş alan)', 'Planı kaydır · 3D’de yörünge'],
  ['Alt + sürükle (kamera)', 'Kamerayı hedefiyle birlikte taşı'],
  ['Shift + sürükle', 'Grid snap’i kapat'],
  ['Klip kenarı sürükle', 'Shot’ı kırp / uzat'],
  ['◆ tık · Shift+tık', 'Keyframe’e git · sil'],
];

export function ShortcutSheet() {
  const close = () => useUi.getState().setHelpOpen(false);
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="modal-backdrop" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="modal sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
        <div className="modal-head">
          <strong id="sheet-title">Klavye kısayolları</strong>
          <span className="muted small">Blender düzeni · metin alanındayken tek tuşlar çalışmaz</span>
          <div className="spacer" />
          <button ref={ref} type="button" onClick={close}>Kapat <kbd>Esc</kbd></button>
        </div>
        <div className="modal-body sheet-grid">
          {MENUS.map((m) => {
            const rows = COMMANDS.filter((c) => c.menu === m.id && !c.hidden && c.keys?.length);
            if (!rows.length) return null;
            return (
              <section key={m.id} className="sheet-col">
                <h4>{m.label}</h4>
                <dl>
                  {rows.map((c) => (
                    <div key={c.id} className="sheet-row">
                      <dt>{c.label}</dt>
                      <dd>{c.keys!.map((k) => <kbd key={k}>{formatShortcut(k)}</kbd>)}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            );
          })}
          <section className="sheet-col">
            <h4>Fare</h4>
            <dl>
              {MOUSE.map(([k, v]) => (
                <div key={k} className="sheet-row">
                  <dt>{v}</dt>
                  <dd><kbd>{k}</kbd></dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      </div>
    </div>
  );
}

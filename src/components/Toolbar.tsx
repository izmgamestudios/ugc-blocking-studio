// src/components/Toolbar.tsx
// Tool header under the menu bar (Blender's viewport header): history, transform mode, add, view toggles.
import { useStore } from '../store';
import { useUi } from '../ui';
import { COMMAND_MAP, runCommand } from '../lib/commands';
import { formatShortcut } from '../lib/shortcuts';

const tip = (id: string) => {
  const c = COMMAND_MAP[id];
  return c.keys?.[0] ? `${c.label} (${formatShortcut(c.keys[0])})` : c.label;
};

export function Toolbar() {
  const mode = useStore((s) => s.transformMode);
  const tool = useStore((s) => s.tool);
  const cutaway = useStore((s) => s.cutaway);
  const sketch = useStore((s) => s.editorSketch);
  const canUndo = useStore((s) => s.past.length > 0);
  const canRedo = useStore((s) => s.future.length > 0);

  return (
    <div className="toolbar" role="toolbar" aria-label="Araç başlığı">
      <div className="group">
        <button type="button" className="ghost" disabled={!canUndo} onClick={() => runCommand('edit.undo')} title={tip('edit.undo')} aria-label="Geri al">↶</button>
        <button type="button" className="ghost" disabled={!canRedo} onClick={() => runCommand('edit.redo')} title={tip('edit.redo')} aria-label="Yinele">↷</button>
      </div>

      <div className="group seg" role="group" aria-label="Dönüşüm">
        <button type="button" aria-pressed={mode === 'translate'} className={mode === 'translate' ? 'on' : ''} onClick={() => runCommand('obj.move')} title={tip('obj.move')}>Taşı <kbd>G</kbd></button>
        <button type="button" aria-pressed={mode === 'rotate'} className={mode === 'rotate' ? 'on' : ''} onClick={() => runCommand('obj.rotate')} title={tip('obj.rotate')}>Döndür <kbd>R</kbd></button>
        <button type="button" aria-pressed={mode === 'scale'} className={mode === 'scale' ? 'on' : ''} onClick={() => runCommand('obj.scale')} title={tip('obj.scale')}>Ölçekle <kbd>S</kbd></button>
      </div>

      <div className="group">
        <button
          type="button"
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            useUi.getState().openAddMenu({ x: r.left, y: r.bottom + 4 });
          }}
          title={tip('add.menu')}
        >
          Ekle ▾ <kbd>⇧A</kbd>
        </button>
        <button type="button" aria-pressed={tool === 'room'} className={tool === 'room' ? 'on' : ''} onClick={() => runCommand('add.room')} title={tip('add.room')}>
          ▭ Oda çiz <kbd>O</kbd>
        </button>
      </div>

      <div className="spacer" />

      <div className="group">
        <button type="button" aria-pressed={cutaway} className={cutaway ? 'on' : ''} onClick={() => runCommand('view.cutaway')} title={tip('view.cutaway')}>Cutaway</button>
        <button type="button" aria-pressed={sketch} className={sketch ? 'on' : ''} onClick={() => runCommand('view.sketch')} title={tip('view.sketch')}>Eskiz 3D</button>
        <button type="button" className="ghost" onClick={() => runCommand('edit.search')} title={tip('edit.search')}>⌕ Ara <kbd>F3</kbd></button>
      </div>
    </div>
  );
}

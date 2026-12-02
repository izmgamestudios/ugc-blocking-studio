// src/components/StatusBar.tsx
// Blender-style status bar: context key hints (left), selection (center), scene stats (right).
import { useStore } from '../store';
import { useUi } from '../ui';
import { findEntity } from '../lib/scene';
import { totalDuration } from '../lib/shots';

function Hint({ k, children }: { k: string; children: string }) {
  return (
    <span className="hint">
      <kbd>{k}</kbd> {children}
    </span>
  );
}

export function StatusBar() {
  const scene = useStore((s) => s.scene);
  const selectedId = useStore((s) => s.selectedId);
  const selectedRoomId = useStore((s) => s.selectedRoomId);
  const tool = useStore((s) => s.tool);
  const workspace = useUi((s) => s.workspace);
  const sel = findEntity(scene, selectedId);
  const room = scene.rooms.find((r) => r.id === selectedRoomId);

  return (
    <footer className="statusbar" aria-label="Durum çubuğu">
      <div className="status-hints">
        {tool === 'room' ? (
          <>
            <Hint k="Sürükle">oda çiz</Hint>
            <Hint k="Shift">snap kapalı</Hint>
            <Hint k="Esc">iptal</Hint>
          </>
        ) : sel ? (
          <>
            <Hint k="G">taşı</Hint>
            <Hint k="R">döndür</Hint>
            <Hint k="S">ölçekle</Hint>
            <Hint k="⇧D">çoğalt</Hint>
            <Hint k="X">sil</Hint>
          </>
        ) : (
          <>
            <Hint k="⇧A">ekle</Hint>
            <Hint k="F3">ara</Hint>
            <Hint k="Space">oynat</Hint>
            <Hint k="Ctrl+Space">paneli büyüt</Hint>
            <Hint k="F1">kısayollar</Hint>
          </>
        )}
      </div>
      <div className="status-sel">
        {sel ? `${sel.name}` : room ? `${room.code} · ${room.name}` : workspace === 'layout' ? '' : `Workspace: ${workspace}`}
      </div>
      <div className="status-stats">
        {scene.props.length} obje · {scene.cameras.length} kamera · {scene.lights.length} ışık · {scene.shots.length} shot · {totalDuration(scene.shots).toFixed(1)} sn
      </div>
    </footer>
  );
}

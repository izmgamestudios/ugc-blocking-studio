// src/App.tsx
import { useEffect, useState } from 'react';
import { useStore } from './store';
import { Toolbar } from './components/Toolbar';
import { Plan2D } from './components/Plan2D';
import { Viewport3D } from './components/Viewport3D';
import { CameraView } from './components/CameraView';
import { Inspector } from './components/Inspector';
import { ShotList } from './components/ShotList';
import { StoryboardModal } from './components/StoryboardModal';
import { LeftPanel } from './components/LeftPanel';
import { Timeline } from './components/Timeline';
import { ExportModal } from './components/ExportModal';
import { toRad } from './lib/math';

function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      const st = useStore.getState();
      if (st.storyboardOpen || st.exportOpen) return;
      if (e.key === ' ') { e.preventDefault(); if (st.playing) st.stop(); else st.playSequence(); return; }
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (mod && k === 'z' && !e.shiftKey) { e.preventDefault(); st.undo(); }
      else if (mod && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); st.redo(); }
      else if (mod && k === 'd') { e.preventDefault(); st.duplicateSelected(); }
      else if (k === 'delete' || k === 'backspace') { e.preventDefault(); st.removeSelected(); }
      else if (k === 'g') st.setTransformMode('translate');
      else if (k === 'r') st.setTransformMode('rotate');
      else if (k === 's') st.setTransformMode('scale');
      else if (k === 'o') st.setTool(st.tool === 'room' ? 'select' : 'room');
      else if (k === 'b') st.splitAtPlayhead();
      else if (k === 'k') st.addKeyframe();
      else if (k === 'q') st.rotateSelected(toRad(15));
      else if (k === 'e') st.rotateSelected(toRad(-15));
      else if (k === 'escape') { st.select(null); st.selectRoom(null); st.setTool('select'); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

/** Advances the playhead while playing (single rAF loop for the whole app). */
function usePlayback() {
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const st = useStore.getState();
      const pl = st.playing;
      if (pl) {
        const t = pl.from + (performance.now() - pl.start) / 1000;
        if (t >= pl.until) {
          st.setPlayhead(pl.until - 0.001);
          st.stop();
        } else st.setPlayhead(t);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
}

function Bottom() {
  const [tab, setTab] = useState<'timeline' | 'shots'>('timeline');
  return (
    <section className="bottom">
      <div className="seg bottom-tabs">
        <button type="button" className={tab === 'timeline' ? 'on' : ''} onClick={() => setTab('timeline')}>Timeline</button>
        <button type="button" className={tab === 'shots' ? 'on' : ''} onClick={() => setTab('shots')}>Shot list</button>
      </div>
      {tab === 'timeline' ? <Timeline /> : <ShotList />}
    </section>
  );
}

export default function App() {
  useShortcuts();
  usePlayback();
  const exportOpen = useStore((s) => s.exportOpen);
  const storyboardOpen = useStore((s) => s.storyboardOpen);
  const toast = useStore((s) => s.toast);
  return (
    <div className="app">
      <Toolbar />
      <main className="workspace">
        <LeftPanel />
        <section className="pane" aria-label="2D plan">
          <div className="pane-title">2D Plan · üstten</div>
          <Plan2D />
        </section>
        <section className="pane" aria-label="3D görünüm">
          <div className="pane-title">3D · low-poly greybox</div>
          <div className="pane-body">
            <Viewport3D />
          </div>
        </section>
        <aside className="side">
          <CameraView />
          <Inspector />
        </aside>
      </main>
      <Bottom />
      {exportOpen && <ExportModal />}
      {storyboardOpen && <StoryboardModal />}
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}

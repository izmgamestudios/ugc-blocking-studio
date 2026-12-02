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
import { MenuBar } from './components/MenuBar';
import { ToolShelf } from './components/ToolShelf';
import { StatusBar } from './components/StatusBar';
import { CommandSearch } from './components/CommandSearch';
import { ShortcutSheet } from './components/ShortcutSheet';
import { AddMenu } from './components/AddMenu';
import { TechniqueLibrary } from './components/TechniqueLibrary';
import { MobileShell } from './components/MobileShell';
import { useIsMobile } from './components/useIsMobile';
import { MediaPanel } from './media/MediaPanel';
import { PhoneModal } from './media/PhoneModal';
import { DeviceTest } from './diagnostics/DeviceTest';
import { FeedbackForm } from './feedback/FeedbackForm';
import { Tutorial } from './components/Tutorial';
import { tutorialPending, useUi, type PaneId } from './ui';
import { COMMANDS, runCommand } from './lib/commands';
import { isTypingTarget, matches, parseShortcut } from './lib/shortcuts';

const PARSED = COMMANDS.flatMap((c) => (c.keys ?? []).map((k) => ({ c, combo: parseShortcut(k) })));

/** Routes keydown to the command registry (see src/lib/commands.ts). */
function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const st = useStore.getState();
      const ui = useUi.getState();
      if (st.storyboardOpen || st.exportOpen || ui.searchOpen || ui.helpOpen || ui.addMenuAt || ui.libraryTab || ui.phoneOpen || ui.devTestOpen || ui.feedback) return;
      if (e.repeat && !e.key.startsWith('Arrow')) return;
      const typing = isTypingTarget(e.target);
      if (typing && e.key === 'Escape') {
        (e.target as HTMLElement).blur();
        return;
      }
      // Let open header menus handle their own arrows / Esc.
      if ((e.target as HTMLElement | null)?.closest?.('.menus')) return;
      const hit = PARSED.find(({ c, combo }) => matches(e, combo) && (!typing || c.global));
      if (!hit) return;
      e.preventDefault();
      runCommand(hit.c.id);
    };
    const onMove = (e: PointerEvent) => useUi.getState().setPointer(e.clientX, e.clientY);
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointermove', onMove);
    };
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
  const { workspace, toolShelf, sidebar, library, searchOpen, helpOpen, addMenuAt, libraryTab, phoneOpen, sideTab, devTestOpen, feedback } = useUi();
  const mobile = useIsMobile();
  useEffect(() => {
    if (tutorialPending()) useUi.getState().setTutorialStep(0);
  }, []);
  const showPlan = workspace !== '3d';
  const show3d = workspace !== 'plan';
  const cols = [
    library && 'var(--library-w)',
    toolShelf && 'var(--shelf-w)',
    showPlan && 'minmax(0, 1fr)',
    show3d && 'minmax(0, 1fr)',
    sidebar && 'var(--inspector-w)',
  ].filter(Boolean).join(' ');
  const hover = (p: PaneId | null) => () => useUi.getState().setHoveredPane(p);

  return (
    <div className="app">
      {mobile ? (
        <MobileShell timeline={<Bottom />} />
      ) : (
        <>
      <MenuBar />
      <Toolbar />
      <main className="workspace" style={{ gridTemplateColumns: cols }} data-workspace={workspace}>
        {library && <LeftPanel />}
        {toolShelf && <ToolShelf />}
        {showPlan && (
          <section className="pane" aria-label="2D plan" onPointerEnter={hover('plan')} onPointerLeave={hover(null)}>
            <div className="pane-title">2D Plan · üstten</div>
            <Plan2D />
          </section>
        )}
        {show3d && (
          <section className="pane" aria-label="3D görünüm" onPointerEnter={hover('3d')} onPointerLeave={hover(null)}>
            <div className="pane-title">3D · low-poly greybox</div>
            <div className="pane-body">
              <Viewport3D />
            </div>
          </section>
        )}
        {sidebar && (
          <aside className="side" aria-label="Yan panel">
            <CameraView />
            <div className="seg side-tabs" role="tablist" aria-label="Yan panel">
              <button type="button" role="tab" aria-selected={sideTab === 'props'} className={sideTab === 'props' ? 'on' : ''} onClick={() => useUi.getState().setSideTab('props')}>Özellikler</button>
              <button type="button" role="tab" aria-selected={sideTab === 'media'} className={sideTab === 'media' ? 'on' : ''} onClick={() => useUi.getState().setSideTab('media')}>Medya <kbd>M</kbd></button>
            </div>
            {sideTab === 'props' ? <Inspector /> : <MediaPanel />}
          </aside>
        )}
      </main>
      <Bottom />
      <StatusBar />
        </>
      )}
      {exportOpen && <ExportModal />}
      {storyboardOpen && <StoryboardModal />}
      {searchOpen && <CommandSearch />}
      {helpOpen && <ShortcutSheet />}
      {addMenuAt && <AddMenu />}
      {libraryTab && <TechniqueLibrary />}
      {phoneOpen && <PhoneModal />}
      {feedback && (
        <div className="modal-backdrop" onPointerDown={(e) => e.target === e.currentTarget && useUi.getState().closeFeedback()}>
          <div className="modal small-modal" role="dialog" aria-modal="true" aria-label="Geri bildirim">
            <div className="modal-body">
              <FeedbackForm page="studio" deviceReport={feedback.report} onClose={() => useUi.getState().closeFeedback()} />
            </div>
          </div>
        </div>
      )}
      {devTestOpen && (
        <div className="modal-backdrop" onPointerDown={(e) => e.target === e.currentTarget && useUi.getState().setDevTestOpen(false)}>
          <div className="modal small-modal devtest-modal" role="dialog" aria-modal="true" aria-label="Cihaz testi">
            <div className="modal-body">
              <DeviceTest onClose={() => useUi.getState().setDevTestOpen(false)} onSendFeedback={(r) => useUi.getState().openFeedback(r)} />
            </div>
          </div>
        </div>
      )}
      <Tutorial />
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}

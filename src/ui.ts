// src/ui.ts
// Editor chrome state (panels, workspaces, popups). Kept apart from the scene store so it never
// enters undo history or the autosaved scene.
import { create } from 'zustand';

export type Workspace = 'layout' | 'plan' | '3d';
export type LibraryTab = 'techniques' | 'templates' | 'sources';
export type MobilePane = 'plan' | '3d' | 'camera' | 'timeline' | 'library';

/** Phone layout breakpoint (matches styles.css). */
export const MOBILE_QUERY = '(max-width: 760px)';
export type PaneId = 'plan' | '3d';

export const WORKSPACES: { id: Workspace; label: string }[] = [
  { id: 'layout', label: 'Layout' },
  { id: 'plan', label: 'Plan' },
  { id: '3d', label: '3D' },
];

interface UiState {
  workspace: Workspace;
  toolShelf: boolean;
  sidebar: boolean;
  library: boolean;
  /** Pane under the pointer: Ctrl+Space maximizes it, Shift+A opens there. */
  hoveredPane: PaneId | null;
  pointer: { x: number; y: number };
  searchOpen: boolean;
  helpOpen: boolean;
  addMenuAt: { x: number; y: number } | null;
  /** Technique library drawer (null = closed). */
  libraryTab: LibraryTab | null;
  /** Tutorial step index (null = closed). */
  tutorialStep: number | null;
  /** Phone camera QR dialog. */
  phoneOpen: boolean;
  /** Device test dialog (beta QA). */
  devTestOpen: boolean;
  /** Beta feedback dialog; `report` pre-attaches a device-test report. */
  feedback: { report?: string } | null;
  /** Sidebar lower half: object properties or media layers. */
  sideTab: 'props' | 'media';
  /** Phone layout: the one pane on screen, and the ☰ menu sheet. */
  mobilePane: MobilePane;
  menuSheet: boolean;
  /** Server API reachable (null = not checked yet). */
  online: boolean | null;
  /** Increment-only signals for actions owned by a component (plan fit, PNG capture). */
  fitPlanSignal: number;
  pngSignal: number;

  setWorkspace: (w: Workspace) => void;
  cycleWorkspace: (dir: 1 | -1) => void;
  toggle: (key: 'toolShelf' | 'sidebar' | 'library') => void;
  setHoveredPane: (p: PaneId | null) => void;
  setPointer: (x: number, y: number) => void;
  setSearchOpen: (v: boolean) => void;
  setHelpOpen: (v: boolean) => void;
  openAddMenu: (at?: { x: number; y: number }) => void;
  closeAddMenu: () => void;
  setOnline: (v: boolean) => void;
  openLibrary: (tab?: LibraryTab | null) => void;
  setTutorialStep: (step: number | null) => void;
  setPhoneOpen: (v: boolean) => void;
  setDevTestOpen: (v: boolean) => void;
  openFeedback: (report?: string) => void;
  closeFeedback: () => void;
  setSideTab: (t: 'props' | 'media') => void;
  setMobilePane: (p: MobilePane) => void;
  setMenuSheet: (v: boolean) => void;
  fitPlan: () => void;
  capturePng: () => void;
}

export const isMobile = (): boolean => typeof window !== 'undefined' && !!window.matchMedia?.(MOBILE_QUERY).matches;

const PANELS_KEY = 'ugc-blocking-studio:panels';
export const TUTORIAL_KEY = 'ugc-blocking-studio:tutorial';

/** True on a browser that has never finished or skipped the tutorial. */
export function tutorialPending(): boolean {
  try {
    return localStorage.getItem(TUTORIAL_KEY) !== 'done';
  } catch {
    return false;
  }
}

function loadPanels(): Pick<UiState, 'toolShelf' | 'sidebar' | 'library'> {
  const fallback = { toolShelf: true, sidebar: true, library: true };
  try {
    const raw = localStorage.getItem(PANELS_KEY);
    if (!raw) return fallback;
    const p = JSON.parse(raw) as Partial<typeof fallback>;
    return {
      toolShelf: typeof p.toolShelf === 'boolean' ? p.toolShelf : true,
      sidebar: typeof p.sidebar === 'boolean' ? p.sidebar : true,
      library: typeof p.library === 'boolean' ? p.library : true,
    };
  } catch {
    return fallback;
  }
}

function savePanels(s: Pick<UiState, 'toolShelf' | 'sidebar' | 'library'>) {
  try {
    localStorage.setItem(PANELS_KEY, JSON.stringify({ toolShelf: s.toolShelf, sidebar: s.sidebar, library: s.library }));
  } catch {
    /* storage unavailable: panels just reset next load */
  }
}

export const useUi = create<UiState>((set, get) => ({
  workspace: 'layout',
  ...loadPanels(),
  hoveredPane: null,
  pointer: { x: 0, y: 0 },
  searchOpen: false,
  helpOpen: false,
  addMenuAt: null,
  libraryTab: null,
  tutorialStep: null,
  phoneOpen: false,
  devTestOpen: false,
  feedback: null,
  sideTab: 'props',
  mobilePane: 'plan',
  menuSheet: false,
  online: null,
  fitPlanSignal: 0,
  pngSignal: 0,

  setWorkspace: (workspace) => set({ workspace }),
  cycleWorkspace: (dir) => {
    const i = WORKSPACES.findIndex((w) => w.id === get().workspace);
    const next = WORKSPACES[(i + dir + WORKSPACES.length) % WORKSPACES.length];
    set({ workspace: next.id });
  },
  toggle: (key) => {
    set({ [key]: !get()[key] } as Pick<UiState, typeof key>);
    savePanels(get());
  },
  setHoveredPane: (hoveredPane) => set({ hoveredPane }),
  setPointer: (x, y) => set({ pointer: { x, y } }),
  setSearchOpen: (searchOpen) => set({ searchOpen, addMenuAt: null, helpOpen: false }),
  setHelpOpen: (helpOpen) => set({ helpOpen, searchOpen: false, addMenuAt: null }),
  openAddMenu: (at) => set({ addMenuAt: at ?? get().pointer, searchOpen: false, helpOpen: false }),
  closeAddMenu: () => set({ addMenuAt: null }),
  setOnline: (online) => set({ online }),
  openLibrary: (tab = 'techniques') => set({ libraryTab: tab, searchOpen: false, helpOpen: false, addMenuAt: null }),
  setTutorialStep: (tutorialStep) => {
    set({ tutorialStep });
    if (tutorialStep === null) {
      try {
        localStorage.setItem(TUTORIAL_KEY, 'done');
      } catch {
        /* storage unavailable: tutorial may show again next visit */
      }
    }
  },
  setPhoneOpen: (phoneOpen) =>
    set({ phoneOpen, menuSheet: false, sideTab: phoneOpen ? 'media' : get().sideTab, sidebar: phoneOpen ? true : get().sidebar, ...(phoneOpen && isMobile() ? { mobilePane: 'camera' as const } : {}) }),
  // On phones the side panel is the Kamera pane, so switching tabs also brings that pane up.
  setDevTestOpen: (devTestOpen) => set({ devTestOpen, menuSheet: false }),
  openFeedback: (report) => set({ feedback: { report }, devTestOpen: false, menuSheet: false }),
  closeFeedback: () => set({ feedback: null }),
  setSideTab: (sideTab) => set({ sideTab, sidebar: true, ...(isMobile() ? { mobilePane: 'camera' as const } : {}) }),
  setMobilePane: (mobilePane) => set({ mobilePane, menuSheet: false }),
  setMenuSheet: (menuSheet) => set({ menuSheet }),
  fitPlan: () => set({ fitPlanSignal: get().fitPlanSignal + 1 }),
  capturePng: () => set({ pngSignal: get().pngSignal + 1 }),
}));

// src/lib/commands.ts
// One registry for every editor action. Menus, keyboard shortcuts, F3 search and the shortcut
// sheet all read from here, so a shortcut shown in a menu is always the one that works.
import { useStore } from '../store';
import { useUi } from '../ui';
import { toRad } from './math';
import { findEntity } from './scene';
import { shotAt, shotStart, totalDuration } from './shots';
import { exportCmrtdz, exportJson, loadPreset, loadPresetAll, newScene, pickCmrtdzFile, pickImportFile, save } from './fileActions';
import { cite, TECHNIQUES } from './techniques';
import { TEMPLATES } from './templates';
import { addWebcam } from '../media/store';
import { APP_VERSION, EARLY_ACCESS } from '../version';

export type MenuId = 'file' | 'edit' | 'add' | 'object' | 'view' | 'playback' | 'shoot' | 'render' | 'help';

export const MENUS: { id: MenuId; label: string }[] = [
  { id: 'file', label: 'Dosya' },
  { id: 'edit', label: 'Düzenle' },
  { id: 'add', label: 'Ekle' },
  { id: 'object', label: 'Nesne' },
  { id: 'view', label: 'Görünüm' },
  { id: 'playback', label: 'Oynatma' },
  { id: 'shoot', label: 'Çekim' },
  { id: 'render', label: 'Render' },
  { id: 'help', label: 'Yardım' },
];

export interface Command {
  id: string;
  label: string;
  menu: MenuId;
  /** Starts a new group (separator above) inside its menu. */
  group?: string;
  /** Shortcut strings; the first one is shown in menus. */
  keys?: string[];
  /** Fires even while a text field has focus (F-keys, Ctrl+S). */
  global?: boolean;
  /** Extra words for F3 search. */
  hint?: string;
  run: () => void;
  enabled?: () => boolean;
  /** Toggle state, drawn as a check mark in menus. */
  checked?: () => boolean;
  /** Reachable from F3 search only (keeps long lists out of menus). */
  hidden?: boolean;
}

const st = () => useStore.getState();
const ui = () => useUi.getState();
const FRAME = 1 / 30;

const selectedEntity = () => {
  const s = st();
  return findEntity(s.scene, s.selectedId);
};
const selectedCamera = () => {
  const e = selectedEntity();
  return e?.type === 'camera' ? e : undefined;
};
const hasSelection = () => !!st().selectedId;
const hasShots = () => st().scene.shots.length > 0;

function seek(t: number) {
  const s = st();
  const end = totalDuration(s.scene.shots);
  s.setPlayhead(Math.max(0, Math.min(Math.max(0, end - 0.001), t)));
}

function jumpShot(dir: 1 | -1) {
  const s = st();
  const shots = s.scene.shots;
  if (!shots.length) return;
  const hit = shotAt(shots, s.playhead);
  const i = hit ? hit.index : 0;
  const next = shots[Math.max(0, Math.min(shots.length - 1, i + dir))];
  s.setActiveShot(next.id);
  s.setPlayhead(shotStart(shots, next.id));
}

export const COMMANDS: Command[] = [
  // Dosya
  { id: 'file.new', label: 'Yeni sahne', menu: 'file', keys: ['Alt+N'], run: newScene },
  { id: 'file.preset', label: 'UGC House preset (S1 · 3 set)', menu: 'file', hint: 'set bible şablon', run: loadPreset },
  { id: 'file.presetAll', label: 'UGC House — tüm setler (9 set · 27 kamera)', menu: 'file', hint: 'set bible s2 s3 balkon vanity yatak', run: loadPresetAll },
  { id: 'file.save', label: 'Kaydet', menu: 'file', group: 'io', keys: ['Ctrl+S'], global: true, run: () => void save() },
  { id: 'file.import', label: 'İçe aktar (JSON)…', menu: 'file', group: 'io', keys: ['Ctrl+O'], global: true, run: pickImportFile },
  { id: 'file.cmrtdzExport', label: 'Dışa aktar (.cmrtdz: sahne + hareket logları)', menu: 'file', group: 'cmrtdz', keys: ['Ctrl+Shift+E'], global: true, hint: 'cmrtdz export kamera hareket', run: () => void exportCmrtdz() },
  { id: 'file.cmrtdzImport', label: 'İçe aktar (.cmrtdz)…', menu: 'file', group: 'cmrtdz', keys: ['Ctrl+Shift+O'], global: true, hint: 'cmrtdz import kamera hareket', run: pickCmrtdzFile },
  { id: 'file.export', label: 'JSON indir', menu: 'file', group: 'io', keys: ['Ctrl+Shift+S'], global: true, run: exportJson },

  // Düzenle
  { id: 'edit.undo', label: 'Geri al', menu: 'edit', keys: ['Ctrl+Z'], run: () => st().undo(), enabled: () => st().past.length > 0 },
  { id: 'edit.redo', label: 'Yinele', menu: 'edit', keys: ['Ctrl+Shift+Z', 'Ctrl+Y'], run: () => st().redo(), enabled: () => st().future.length > 0 },
  { id: 'edit.duplicate', label: 'Çoğalt', menu: 'edit', group: 'sel', keys: ['Shift+D', 'Ctrl+D'], run: () => st().duplicateSelected(), enabled: hasSelection },
  { id: 'edit.delete', label: 'Sil', menu: 'edit', group: 'sel', keys: ['X', 'Delete', 'Backspace'], run: () => st().removeSelected(), enabled: hasSelection },
  {
    id: 'edit.deselect',
    label: 'Seçimi kaldır',
    menu: 'edit',
    group: 'sel',
    keys: ['Alt+A', 'Escape'],
    run: () => {
      const s = st();
      s.select(null);
      s.selectRoom(null);
      s.setTool('select');
    },
  },
  { id: 'edit.search', label: 'Komut ara…', menu: 'edit', group: 'search', keys: ['F3'], global: true, run: () => ui().setSearchOpen(true) },
  { id: 'edit.houseStandard', label: 'Işıkları house standardına kilitle', menu: 'edit', group: 'search', hint: 'kelvin 4300 2700', run: () => st().houseStandard() },

  // Ekle
  { id: 'add.menu', label: 'Ekle menüsü (imleçte)', menu: 'add', keys: ['Shift+A'], run: () => ui().openAddMenu() },
  { id: 'add.box', label: 'Kutu', menu: 'add', group: 'mesh', hint: 'prop', run: () => st().addProp('box') },
  { id: 'add.cylinder', label: 'Silindir', menu: 'add', group: 'mesh', hint: 'prop', run: () => st().addProp('cylinder') },
  { id: 'add.person', label: 'Creator', menu: 'add', group: 'mesh', hint: 'insan kişi oyuncu', run: () => st().addProp('person') },
  { id: 'add.wall', label: 'Duvar', menu: 'add', group: 'mesh', run: () => st().addProp('wall') },
  { id: 'add.room', label: 'Oda çiz', menu: 'add', group: 'mesh', keys: ['O'], run: () => st().setTool(st().tool === 'room' ? 'select' : 'room') },
  { id: 'add.camera', label: 'Kamera', menu: 'add', group: 'rig', run: () => st().addCamera() },
  { id: 'add.key', label: 'Key ışık', menu: 'add', group: 'rig', hint: 'light', run: () => st().addLight('key') },
  { id: 'add.fill', label: 'Fill ışık', menu: 'add', group: 'rig', hint: 'light', run: () => st().addLight('fill') },
  { id: 'add.back', label: 'Back ışık', menu: 'add', group: 'rig', hint: 'light rim', run: () => st().addLight('back') },
  { id: 'add.practical', label: 'Practical', menu: 'add', group: 'rig', hint: 'lamba light 2700', run: () => st().addLight('practical') },
  {
    id: 'add.media',
    label: 'Video / görsel katmanı…',
    menu: 'add',
    group: 'media',
    hint: 'medya dosya klip mp4 resim',
    run: () => {
      ui().setSideTab('media');
      requestAnimationFrame(() => document.getElementById('media-file-input')?.click());
    },
  },
  {
    id: 'add.webcam',
    label: 'Webcam katmanı',
    menu: 'add',
    group: 'media',
    hint: 'kamera canlı',
    run: () => {
      ui().setSideTab('media');
      void addWebcam().catch(() => st().notify('Kamera açılamadı (HTTPS ve izin gerekli).'));
    },
  },
  { id: 'add.phone', label: 'Telefon kamerası (QR)…', menu: 'add', group: 'media', hint: 'mobil qr canlı yayın', run: () => ui().setPhoneOpen(true) },
  { id: 'add.shot', label: 'Shot (seçili kamera)', menu: 'add', group: 'shot', run: () => st().addShot(selectedCamera()?.id), enabled: () => !!selectedCamera() },

  // Nesne
  { id: 'obj.select', label: 'Seç aracı', menu: 'object', keys: ['W'], run: () => st().setTool('select'), checked: () => st().tool === 'select' },
  { id: 'obj.move', label: 'Taşı', menu: 'object', keys: ['G'], run: () => st().setTransformMode('translate'), checked: () => st().transformMode === 'translate' },
  { id: 'obj.rotate', label: 'Döndür', menu: 'object', keys: ['R'], run: () => st().setTransformMode('rotate'), checked: () => st().transformMode === 'rotate' },
  { id: 'obj.scale', label: 'Ölçekle', menu: 'object', keys: ['S'], run: () => st().setTransformMode('scale'), checked: () => st().transformMode === 'scale' },
  { id: 'obj.rotL', label: '15° sola döndür', menu: 'object', group: 'step', keys: ['Q'], run: () => st().rotateSelected(toRad(15)), enabled: hasSelection },
  { id: 'obj.rotR', label: '15° sağa döndür', menu: 'object', group: 'step', keys: ['E'], run: () => st().rotateSelected(toRad(-15)), enabled: hasSelection },
  { id: 'obj.aim', label: "Kamerayı hero'ya çevir", menu: 'object', group: 'cam', keys: ['Ctrl+T'], global: false, run: () => { const c = selectedCamera(); if (c) st().aimCamera(c.id); }, enabled: () => !!selectedCamera() },
  { id: 'obj.threePoint', label: '3-nokta ışık (seçili kamera)', menu: 'object', group: 'cam', run: () => { const c = selectedCamera(); if (c) st().autoLights(c.id); }, enabled: () => !!selectedCamera() },
  { id: 'obj.autoRoom', label: 'Oto A/B/C (seçili oda)', menu: 'object', group: 'cam', hint: 'otomatik kamera açı', run: () => { const r = st().selectedRoomId; if (r) st().autoRoom(r); }, enabled: () => !!st().selectedRoomId },

  // Görünüm
  { id: 'view.toolShelf', label: 'Araç rafı', menu: 'view', keys: ['T'], run: () => ui().toggle('toolShelf'), checked: () => ui().toolShelf },
  { id: 'view.sidebar', label: 'Yan panel (kamera + özellikler)', menu: 'view', keys: ['N'], run: () => ui().toggle('sidebar'), checked: () => ui().sidebar },
  {
    id: 'view.media',
    label: 'Yan panel: Medya / Özellikler',
    menu: 'view',
    keys: ['M'],
    hint: 'medya katman video',
    run: () => ui().setSideTab(ui().sideTab === 'media' ? 'props' : 'media'),
    checked: () => ui().sidebar && ui().sideTab === 'media',
  },
  { id: 'view.library', label: 'Kütüphane / katmanlar', menu: 'view', keys: ['Shift+T'], run: () => ui().toggle('library'), checked: () => ui().library },
  { id: 'view.layout', label: 'Workspace: Layout', menu: 'view', group: 'ws', keys: ['Numpad5'], run: () => ui().setWorkspace('layout'), checked: () => ui().workspace === 'layout' },
  { id: 'view.plan', label: 'Workspace: Plan (üstten)', menu: 'view', group: 'ws', keys: ['Numpad7', '7'], run: () => ui().setWorkspace('plan'), checked: () => ui().workspace === 'plan' },
  { id: 'view.3d', label: 'Workspace: 3D', menu: 'view', group: 'ws', keys: ['Numpad3', '3'], run: () => ui().setWorkspace('3d'), checked: () => ui().workspace === '3d' },
  { id: 'view.nextWs', label: 'Sonraki workspace', menu: 'view', group: 'ws', keys: ['Ctrl+PageDown'], run: () => ui().cycleWorkspace(1) },
  { id: 'view.prevWs', label: 'Önceki workspace', menu: 'view', group: 'ws', keys: ['Ctrl+PageUp'], run: () => ui().cycleWorkspace(-1) },
  {
    id: 'view.maximize',
    label: 'İmleçteki paneli büyüt / geri al',
    menu: 'view',
    group: 'ws',
    keys: ['Ctrl+Space'],
    run: () => {
      const u = ui();
      const pane = u.hoveredPane ?? 'plan';
      u.setWorkspace(u.workspace === 'layout' ? pane : 'layout');
    },
  },
  { id: 'view.fit', label: 'Planı sığdır', menu: 'view', group: 'cam', keys: ['Home'], run: () => ui().fitPlan() },
  { id: 'view.cutaway', label: 'Cutaway (duvarları alçalt)', menu: 'view', group: 'cam', keys: ['Alt+Z'], run: () => st().toggleCutaway(), checked: () => st().cutaway },
  { id: 'view.sketch', label: 'Eskiz 3D', menu: 'view', group: 'cam', keys: ['Shift+Z'], run: () => st().toggleEditorSketch(), checked: () => st().editorSketch },

  // Oynatma
  { id: 'play.toggle', label: 'Oynat / durdur', menu: 'playback', keys: ['Space'], run: () => { const s = st(); if (s.playing) s.stop(); else s.playSequence(); }, enabled: hasShots },
  { id: 'play.start', label: 'Başa git', menu: 'playback', group: 'seek', keys: ['Shift+Left'], run: () => seek(0) },
  { id: 'play.end', label: 'Sona git', menu: 'playback', group: 'seek', keys: ['Shift+Right'], run: () => seek(Infinity) },
  { id: 'play.prevFrame', label: '1 kare geri', menu: 'playback', group: 'seek', keys: ['Left'], run: () => seek(st().playhead - FRAME) },
  { id: 'play.nextFrame', label: '1 kare ileri', menu: 'playback', group: 'seek', keys: ['Right'], run: () => seek(st().playhead + FRAME) },
  { id: 'play.nextShot', label: 'Sonraki shot', menu: 'playback', group: 'seek', keys: ['Up'], run: () => jumpShot(1), enabled: hasShots },
  { id: 'play.prevShot', label: 'Önceki shot', menu: 'playback', group: 'seek', keys: ['Down'], run: () => jumpShot(-1), enabled: hasShots },
  { id: 'play.split', label: "Playhead'de böl", menu: 'playback', group: 'clip', keys: ['B'], run: () => st().splitAtPlayhead(), enabled: hasShots },
  {
    id: 'play.merge',
    label: 'Sağdaki klible birleştir',
    menu: 'playback',
    group: 'clip',
    keys: ['Ctrl+J'],
    run: () => { const id = st().activeShotId; if (id) st().mergeWithNext(id); },
    enabled: () => !!st().activeShotId,
  },
  { id: 'play.keyframe', label: 'Keyframe ekle', menu: 'playback', group: 'clip', keys: ['K', 'I'], run: () => st().addKeyframe(), enabled: hasShots },

  // Çekim: technique library + templates
  { id: 'shoot.library', label: 'Teknik kütüphanesi…', menu: 'shoot', keys: ['L'], hint: 'vineyard çekim teknikleri', run: () => ui().openLibrary('techniques') },
  { id: 'shoot.templates', label: 'Şablonlar…', menu: 'shoot', hint: 'template sekans', run: () => ui().openLibrary('templates') },
  ...TEMPLATES.map((t): Command => ({
    id: `template.${t.id}`,
    label: `Şablon: ${t.name}`,
    menu: 'shoot',
    group: 'templates',
    hint: t.description,
    run: () => st().applyTemplate(t.id),
  })),
  ...TECHNIQUES.filter((t) => t.recipe).map((t): Command => ({
    id: `technique.${t.id}`,
    label: `Teknik: ${t.name}`,
    menu: 'shoot',
    hidden: true,
    hint: `${t.aka ?? ''} ${t.chapter} ${cite(t)}`,
    run: () => st().applyTechnique(t.id),
    enabled: () => st().scene.cameras.length > 0,
  })),
  { id: 'shoot.sources', label: 'Kaynakça', menu: 'shoot', group: 'src', hint: 'atıf referans bibliography', run: () => ui().openLibrary('sources') },

  // Render
  { id: 'render.png', label: 'Kare → PNG', menu: 'render', keys: ['F12'], global: true, run: () => ui().capturePng() },
  { id: 'render.mp4', label: 'Animasyon → MP4…', menu: 'render', keys: ['Ctrl+F12'], global: true, run: () => st().setExportOpen(true), enabled: hasShots },
  {
    id: 'render.composite',
    label: 'Kompozit kayıt (3D + medya)…',
    menu: 'render',
    hint: 'webm video kayıt green screen',
    run: () => {
      ui().setSideTab('media');
      st().notify('Medya panelinde “● Kompozit kayıt” ile başlat.');
    },
  },
  { id: 'render.storyboard', label: 'Storyboard…', menu: 'render', keys: ['Shift+F12'], global: true, run: () => st().setStoryboardOpen(true), enabled: hasShots },

  // Yardım
  { id: 'help.shortcuts', label: 'Klavye kısayolları', menu: 'help', keys: ['F1', 'Shift+?'], global: true, run: () => ui().setHelpOpen(true) },
  {
    id: 'help.about',
    label: 'Hakkında (sürüm)',
    menu: 'help',
    hint: 'version beta teknodoz',
    run: () => st().notify(`UGC Blocking Studio ${APP_VERSION} · Teknodoz · Beta (${EARLY_ACCESS})`),
  },
  { id: 'help.feedback', label: 'Geri bildirim gönder (beta)', menu: 'help', hint: 'feedback hata öneri bug', run: () => ui().openFeedback() },
  { id: 'help.devtest', label: 'Cihaz testi (beta)', menu: 'help', hint: 'qa test cihaz telefon tanı diagnostics', run: () => ui().setDevTestOpen(true) },
  { id: 'help.tutorial', label: 'Adım adım eğitim', menu: 'help', hint: 'tutorial başlangıç rehber', run: () => ui().setTutorialStep(0) },
];

export const COMMAND_MAP: Record<string, Command> = Object.fromEntries(COMMANDS.map((c) => [c.id, c]));

export function isEnabled(c: Command): boolean {
  return c.enabled ? c.enabled() : true;
}

export function runCommand(id: string): boolean {
  const c = COMMAND_MAP[id];
  if (!c || !isEnabled(c)) return false;
  c.run();
  return true;
}

/** Folds case and Turkish diacritics so "isik", "işık" and "IŞIK" all match "ışık". */
export const foldTr = (s: string): string =>
  s.toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/** Plain-text F3 search: every query word must appear in label, id, menu or hint. */
export function searchCommands(query: string, commands: Command[] = COMMANDS): Command[] {
  const norm = foldTr;
  const words = norm(query).split(/\s+/).filter(Boolean);
  if (!words.length) return commands;
  const menuLabel = (m: MenuId) => MENUS.find((x) => x.id === m)?.label ?? '';
  return commands.filter((c) => {
    const hay = norm(`${c.label} ${c.id} ${menuLabel(c.menu)} ${c.hint ?? ''}`);
    return words.every((w) => hay.includes(w));
  });
}

// src/store.ts
import { create } from 'zustand';
import type {
  Layer,
  CameraEntity,
  LightEntity,
  LightRole,
  PropEntity,
  PropKind,
  Room,
  SceneDoc,
  SceneSettings,
  Shot,
  ShotSize,
  Vec3,
  MotionLog,
} from './types';
import { uid } from './lib/math';
import { createUgcHouse, emptyScene } from './presets/ugcHouse';
import { aimAtHero, applyHouseStandard, autoAngles, frameForSize, heroOfRoom, subjectPoint, threePoint } from './lib/auto';
import { clampToRoom, findEntity, isSceneDoc, roomAt, roomCenter, sceneBounds } from './lib/scene';
import { suggestSize } from './lib/lens';
import { PRESET_MAP } from './lib/library';
import { DEFAULT_PROP_LAYER, getLayers, isEditable, SYSTEM_LAYERS } from './lib/layers';
import { lib } from './presets/ugcHouse';
import type { FollowMode } from './lib/view';
import { buildTemplate, TEMPLATE_MAP, techniqueShot } from './lib/templates';
import { TECHNIQUE_MAP } from './lib/techniques';
import { bakeLog, logDuration } from './motion/log';
import { bakeKeys, evalShot, mergeShots, shotAt, shotStart, sortKeys, splitShot, totalDuration } from './lib/shots';

export type TransformMode = 'translate' | 'rotate' | 'scale';
export type Tool = 'select' | 'room';

const AUTOSAVE_KEY = 'ugc-blocking-studio:autosave';
const HISTORY = 80;

interface Playing {
  /** performance.now() at play start */
  start: number;
  /** timeline seconds at play start */
  from: number;
  /** stop at this timeline second */
  until: number;
}

export interface Store {
  scene: SceneDoc;
  past: SceneDoc[];
  future: SceneDoc[];
  selectedId: string | null;
  selectedRoomId: string | null;
  activeShotId: string | null;
  transformMode: TransformMode;
  tool: Tool;
  cutaway: boolean;
  editorSketch: boolean;
  viewSketch: boolean;
  playing: Playing | null;
  /** Timeline playhead (seconds). */
  playhead: number;
  follow: FollowMode;
  setFollow: (f: FollowMode) => void;
  storyboardOpen: boolean;
  exportOpen: boolean;
  toast: string | null;

  setScene: (doc: SceneDoc) => void;
  checkpoint: () => void;
  undo: () => void;
  redo: () => void;
  notify: (msg: string) => void;

  select: (id: string | null) => void;
  selectRoom: (id: string | null) => void;
  setActiveShot: (id: string | null) => void;
  setTransformMode: (m: TransformMode) => void;
  setTool: (t: Tool) => void;
  addPreset: (presetId: string, at?: [number, number]) => void;
  addRoomRect: (rect: [number, number, number, number]) => void;
  moveRoomBy: (roomId: string, dx: number, dz: number, contentIds: string[]) => void;
  commitScale: (id: string, size: Vec3, position: Vec3) => void;
  updateLayer: (id: string, patch: Partial<Layer>) => void;
  addLayer: (name: string) => void;
  removeLayer: (id: string) => void;
  moveLayer: (id: string, dir: -1 | 1) => void;
  assignLayer: (entityId: string, layerId: string) => void;
  toggleCutaway: () => void;
  toggleEditorSketch: () => void;
  setViewSketch: (v: boolean) => void;
  setStoryboardOpen: (v: boolean) => void;

  rename: (name: string) => void;
  updateProp: (id: string, patch: Partial<PropEntity>) => void;
  updateCamera: (id: string, patch: Partial<CameraEntity>) => void;
  updateLight: (id: string, patch: Partial<LightEntity>) => void;
  updateRoom: (id: string, patch: Partial<Room>) => void;
  updateShot: (id: string, patch: Partial<Shot>) => void;
  updateSettings: (patch: Partial<SceneSettings>) => void;

  addRoom: () => void;
  addProp: (kind: BasicKind) => void;
  addCamera: () => void;
  addLight: (role: LightRole) => void;
  removeSelected: () => void;
  duplicateSelected: () => void;
  rotateSelected: (deltaRad: number) => void;

  addShot: (cameraId?: string) => void;
  /** New keyframed shot on a camera performing a library technique (camera entity is not moved). */
  applyTechnique: (techniqueId: string, cameraId?: string) => void;
  /** New camera + shot sequence in a room from a UGC template. */
  applyTemplate: (templateId: string, roomId?: string) => void;
  /** Saves a recorded phone move into the scene (persists with the scene). */
  addMotionLog: (log: MotionLog) => void;
  removeMotionLog: (id: string) => void;
  /** Appends a keyframed shot built from a motion log to the timeline. */
  shotFromLog: (id: string) => void;
  /** Merges logs from a .cmrtdz file; logs whose camera is missing bind to the selected or first camera. */
  importMotionLogs: (logs: MotionLog[]) => number;
  removeShot: (id: string) => void;
  moveShot: (id: string, dir: -1 | 1) => void;

  autoRoom: (roomId: string) => void;
  autoLights: (cameraId: string) => void;
  aimCamera: (cameraId: string) => void;
  frameCamera: (cameraId: string, size: ShotSize) => void;
  houseStandard: () => void;

  play: (shotId: string) => void;
  playSequence: () => void;
  stop: () => void;
  setPlayhead: (t: number) => void;
  setExportOpen: (v: boolean) => void;
  replaceShot: (shot: Shot) => void;
  splitAtPlayhead: () => void;
  mergeWithNext: (shotId: string) => void;
  addKeyframe: () => void;
  removeKeyframe: (shotId: string, index: number) => void;
  goToKeyframe: (shotId: string, index: number) => void;
  clearKeyframes: (shotId: string) => void;
}

function loadInitial(): SceneDoc {
  try {
    const raw = localStorage.getItem(AUTOSAVE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (isSceneDoc(parsed)) return parsed;
    }
  } catch {
    /* ignore corrupt autosave */
  }
  return createUgcHouse();
}

const stamp = (d: SceneDoc): SceneDoc => ({ ...d, updatedAt: new Date().toISOString() });

type BasicKind = Exclude<PropKind, 'preset'>;

const DEFAULT_SIZE: Record<BasicKind, Vec3> = {
  box: [0.6, 0.6, 0.6],
  cylinder: [0.5, 0.8, 0.5],
  person: [0.5, 1.7, 0.35],
  wall: [2, 2.7, 0.1],
};

let toastTimer: ReturnType<typeof setTimeout> | undefined;

export const useStore = create<Store>((set, get) => {
  /** Apply a scene mutation; `history` = push an undo checkpoint first. */
  const mutate = (fn: (d: SceneDoc) => SceneDoc, history = true) => {
    const cur = get().scene;
    const next = stamp(fn(cur));
    set((s) => (history ? { scene: next, past: [...s.past, cur].slice(-HISTORY), future: [] } : { scene: next }));
  };

  /** Where new things go: selected room center, else the scene center. */
  const dropPoint = (y = 0): { p: Vec3; room?: Room } => {
    const { scene, selectedRoomId } = get();
    const room = scene.rooms.find((r) => r.id === selectedRoomId);
    if (room) return { p: roomCenter(room, y), room };
    const [x, z, w, d] = sceneBounds(scene);
    const p: Vec3 = [x + w / 2, y, z + d / 2];
    return { p, room: roomAt(scene, p) };
  };

  return {
    scene: loadInitial(),
    past: [],
    future: [],
    selectedId: null,
    selectedRoomId: null,
    activeShotId: null,
    transformMode: 'translate',
    tool: 'select',
    cutaway: true,
    editorSketch: false,
    viewSketch: false,
    playing: null,
    playhead: 0,
    follow: 'shot',
    setFollow: (f) => set({ follow: f }),
    storyboardOpen: false,
    exportOpen: false,
    toast: null,

    setScene: (doc) =>
      set({ scene: doc, past: [], future: [], selectedId: null, selectedRoomId: null, activeShotId: null, playing: null }),
    checkpoint: () => set((s) => ({ past: [...s.past, s.scene].slice(-HISTORY), future: [] })),
    undo: () => {
      const { past, scene, future } = get();
      const prev = past[past.length - 1];
      if (!prev) return;
      set({ scene: prev, past: past.slice(0, -1), future: [scene, ...future].slice(0, HISTORY) });
    },
    redo: () => {
      const { past, scene, future } = get();
      const next = future[0];
      if (!next) return;
      set({ scene: next, past: [...past, scene].slice(-HISTORY), future: future.slice(1) });
    },
    notify: (msg) => {
      clearTimeout(toastTimer);
      set({ toast: msg });
      toastTimer = setTimeout(() => set({ toast: null }), 3200);
    },

    select: (id) => set({ selectedId: id }),
    selectRoom: (id) => set({ selectedRoomId: id }),
    setActiveShot: (id) => {
      const { scene, playhead } = get();
      const shot = scene.shots.find((s) => s.id === id);
      if (!shot) {
        set({ activeShotId: null, playing: null });
        return;
      }
      const start = shotStart(scene.shots, shot.id);
      const inside = playhead >= start && playhead < start + shot.duration;
      set({ activeShotId: id, playing: null, selectedId: shot.cameraId, playhead: inside ? playhead : start });
    },
    setTransformMode: (m) => set({ transformMode: m }),
    setTool: (t) => set({ tool: t }),

    addPreset: (presetId, at) => {
      const pr = PRESET_MAP[presetId];
      if (!pr) return;
      const { scene } = get();
      const drop = at ? { p: [at[0], 0, at[1]] as Vec3 } : dropPoint(0);
      const prop = lib(presetId, [drop.p[0], drop.p[2]], {}, scene.settings.wallHeight);
      const n = scene.props.filter((p) => p.preset === presetId).length;
      if (n) prop.name = `${pr.name} ${n + 1}`;
      mutate((d) => ({ ...d, props: [...d.props, prop] }));
      set({ selectedId: prop.id });
    },

    addRoomRect: (rect) => {
      const { scene } = get();
      const h = scene.settings.wallHeight;
      const n = scene.rooms.length + 1;
      const room: Room = { id: uid('room'), code: `R${n}`, name: `Oda ${n}`, rect, isSet: true, walls: { n: h, s: h, e: h, w: h } };
      mutate((d) => ({ ...d, rooms: [...d.rooms, room] }));
      set({ selectedRoomId: room.id, selectedId: null, tool: 'select' });
    },

    moveRoomBy: (roomId, dx, dz, ids) => {
      const set2 = new Set(ids);
      const mv = (v: Vec3): Vec3 => [v[0] + dx, v[1], v[2] + dz];
      mutate(
        (d) => ({
          ...d,
          rooms: d.rooms.map((r) => (r.id === roomId ? { ...r, rect: [r.rect[0] + dx, r.rect[1] + dz, r.rect[2], r.rect[3]] } : r)),
          props: d.props.map((p) => (set2.has(p.id) ? { ...p, position: mv(p.position) } : p)),
          cameras: d.cameras.map((c) => (set2.has(c.id) ? { ...c, position: mv(c.position), target: mv(c.target) } : c)),
          lights: d.lights.map((l) => (set2.has(l.id) ? { ...l, position: mv(l.position), target: mv(l.target) } : l)),
        }),
        false,
      );
    },

    commitScale: (id, size, position) =>
      mutate((d) => ({ ...d, props: d.props.map((p) => (p.id === id ? { ...p, size, position } : p)) }), false),

    updateLayer: (id, patch) =>
      mutate((d) => ({ ...d, layers: getLayers(d).map((l) => (l.id === id ? { ...l, ...patch } : l)) })),
    addLayer: (name) => {
      const layer: Layer = { id: uid('layer'), name: name.slice(0, 40) || 'Yeni katman', visible: true, locked: false };
      mutate((d) => ({ ...d, layers: [...getLayers(d), layer] }));
    },
    removeLayer: (id) => {
      const l = getLayers(get().scene).find((x) => x.id === id);
      if (!l || l.builtin) return;
      mutate((d) => ({
        ...d,
        layers: getLayers(d).filter((x) => x.id !== id),
        props: d.props.map((p) => (p.layer === id ? { ...p, layer: DEFAULT_PROP_LAYER } : p)),
      }));
    },
    moveLayer: (id, dir) =>
      mutate((d) => {
        const ls = [...getLayers(d)];
        const i = ls.findIndex((l) => l.id === id);
        const j = i + dir;
        if (i < 0 || j < 0 || j >= ls.length) return d;
        [ls[i], ls[j]] = [ls[j], ls[i]];
        return { ...d, layers: ls };
      }),
    assignLayer: (entityId, layerId) => {
      if (SYSTEM_LAYERS.has(layerId)) return;
      mutate((d) => ({ ...d, props: d.props.map((p) => (p.id === entityId ? { ...p, layer: layerId } : p)) }));
    },
    toggleCutaway: () => set((s) => ({ cutaway: !s.cutaway })),
    toggleEditorSketch: () => set((s) => ({ editorSketch: !s.editorSketch })),
    setViewSketch: (v) => set({ viewSketch: v }),
    setStoryboardOpen: (v) => set({ storyboardOpen: v }),

    rename: (name) => mutate((d) => ({ ...d, name: name.slice(0, 80) }), false),
    updateProp: (id, patch) =>
      mutate((d) => ({ ...d, props: d.props.map((p) => (p.id === id ? { ...p, ...patch } : p)) }), false),
    updateCamera: (id, patch) =>
      mutate((d) => ({ ...d, cameras: d.cameras.map((c) => (c.id === id ? { ...c, ...patch } : c)) }), false),
    updateLight: (id, patch) =>
      mutate((d) => ({ ...d, lights: d.lights.map((l) => (l.id === id ? { ...l, ...patch } : l)) }), false),
    updateRoom: (id, patch) =>
      mutate((d) => ({ ...d, rooms: d.rooms.map((r) => (r.id === id ? { ...r, ...patch } : r)) }), false),
    updateShot: (id, patch) =>
      mutate((d) => ({ ...d, shots: d.shots.map((s) => (s.id === id ? { ...s, ...patch } : s)) }), false),
    updateSettings: (patch) => mutate((d) => ({ ...d, settings: { ...d.settings, ...patch } }), false),

    addRoom: () => {
      const [x, z, , d] = sceneBounds(get().scene);
      const code = `R${get().scene.rooms.length + 1}`;
      const h = get().scene.settings.wallHeight;
      const room: Room = {
        id: uid('room'),
        code,
        name: `Oda ${get().scene.rooms.length + 1}`,
        rect: [x, z + d + 0.5, 4, 3.5],
        isSet: true,
        walls: { n: h, s: h, e: h, w: h },
      };
      mutate((doc) => ({ ...doc, rooms: [...doc.rooms, room] }));
      set({ selectedRoomId: room.id, selectedId: null });
    },

    addProp: (kind) => {
      const size = DEFAULT_SIZE[kind];
      const { p } = dropPoint(size[1] / 2);
      const prop: PropEntity = {
        id: uid('prop'),
        type: 'prop',
        name: kind === 'person' ? 'Creator' : kind === 'wall' ? 'Duvar' : kind === 'cylinder' ? 'Silindir' : 'Kutu',
        kind,
        position: p,
        rotationY: 0,
        size: [...size],
        layer: kind === 'wall' ? 'mimari' : DEFAULT_PROP_LAYER,
      };
      mutate((d) => ({ ...d, props: [...d.props, prop] }));
      set({ selectedId: prop.id });
    },

    addCamera: () => {
      const { scene } = get();
      const { p, room } = dropPoint(1.5);
      const hero = room ? heroOfRoom(scene, room) : undefined;
      const target: Vec3 = hero ? subjectPoint(hero) : [p[0], 0.9, p[2]];
      const raw: Vec3 = [p[0] - 1.2, 1.5, p[2] + 1.2];
      const cam: CameraEntity = {
        id: uid('cam'),
        type: 'camera',
        name: `CAM-${scene.cameras.length + 1}`,
        position: room ? clampToRoom(room, raw, 0.3) : raw,
        target,
        focalMm: 35,
        aspect: '9:16',
        roomId: room?.id,
      };
      mutate((d) => ({ ...d, cameras: [...d.cameras, cam] }));
      set({ selectedId: cam.id });
    },

    addLight: (role) => {
      const { scene } = get();
      const { p, room } = dropPoint(role === 'practical' ? 1.5 : 2.2);
      const light: LightEntity = {
        id: uid('light'),
        type: 'light',
        name: `${role[0].toUpperCase()}${role.slice(1)} ${scene.lights.length + 1}`,
        role,
        position: [p[0] + 0.8, p[1], p[2] - 0.8],
        target: [p[0], role === 'practical' ? 0 : 0.9, p[2]],
        kelvin: role === 'practical' ? scene.settings.practicalKelvin : scene.settings.houseKelvin,
        intensity: role === 'practical' ? 0.6 : role === 'fill' ? 0.35 : 1,
        roomId: room?.id,
      };
      mutate((d) => ({ ...d, lights: [...d.lights, light] }));
      set({ selectedId: light.id });
    },

    removeSelected: () => {
      const { selectedId, selectedRoomId, scene } = get();
      if (selectedId) {
        const e = findEntity(scene, selectedId);
        if (!e || !isEditable(scene, e)) return;
        mutate((d) => ({
          ...d,
          props: d.props.filter((x) => x.id !== selectedId),
          cameras: d.cameras.filter((x) => x.id !== selectedId),
          lights: d.lights.filter((x) => x.id !== selectedId),
          shots: d.shots.filter((s) => s.cameraId !== selectedId),
        }));
        set({ selectedId: null });
      } else if (selectedRoomId) {
        mutate((d) => ({ ...d, rooms: d.rooms.filter((r) => r.id !== selectedRoomId) }));
        set({ selectedRoomId: null });
      }
    },

    duplicateSelected: () => {
      const { selectedId, scene } = get();
      const e = findEntity(scene, selectedId);
      if (!e) return;
      const off = (v: Vec3): Vec3 => [v[0] + 0.4, v[1], v[2] + 0.4];
      if (e.type === 'prop') {
        const c: PropEntity = { ...e, id: uid('prop'), name: `${e.name} kopya`, position: off(e.position), locked: false };
        mutate((d) => ({ ...d, props: [...d.props, c] }));
        set({ selectedId: c.id });
      } else if (e.type === 'camera') {
        const c: CameraEntity = { ...e, id: uid('cam'), name: `${e.name}′`, position: off(e.position), auto: false };
        mutate((d) => ({ ...d, cameras: [...d.cameras, c] }));
        set({ selectedId: c.id });
      } else {
        const c: LightEntity = { ...e, id: uid('light'), name: `${e.name}′`, position: off(e.position), rigFor: undefined };
        mutate((d) => ({ ...d, lights: [...d.lights, c] }));
        set({ selectedId: c.id });
      }
    },

    rotateSelected: (delta) => {
      const { selectedId, scene } = get();
      const e = findEntity(scene, selectedId);
      if (!e || e.type !== 'prop' || !isEditable(scene, e)) return;
      mutate((d) => ({
        ...d,
        props: d.props.map((p) => (p.id === e.id ? { ...p, rotationY: p.rotationY + delta } : p)),
      }));
    },

    addShot: (cameraId) => {
      const { scene, selectedId } = get();
      const cam =
        scene.cameras.find((c) => c.id === cameraId) ??
        scene.cameras.find((c) => c.id === selectedId) ??
        scene.cameras[0];
      if (!cam) {
        get().notify('Önce bir kamera ekle.');
        return;
      }
      const shot: Shot = {
        id: uid('shot'),
        cameraId: cam.id,
        title: `${cam.name} shot`,
        size: suggestSize(cam.focalMm),
        move: 'static',
        amount: 0,
        duration: 3,
        notes: '',
      };
      mutate((d) => ({ ...d, shots: [...d.shots, shot] }));
      set({ activeShotId: shot.id });
    },
    applyTechnique: (techniqueId, cameraId) => {
      const { scene, selectedId, activeShotId } = get();
      const tech = TECHNIQUE_MAP[techniqueId];
      if (!tech?.recipe) {
        get().notify('Bu teknik bir referans kartı; otomatik shot üretmez.');
        return;
      }
      const activeCam = scene.shots.find((x) => x.id === activeShotId)?.cameraId;
      const cam =
        scene.cameras.find((c) => c.id === cameraId) ??
        scene.cameras.find((c) => c.id === selectedId) ??
        scene.cameras.find((c) => c.id === activeCam);
      if (!cam) {
        get().notify('Önce bir kamera seç (planda ya da Katmanlar’da).');
        return;
      }
      const shot = techniqueShot(tech, cam, scene);
      if (!shot) return;
      mutate((d) => ({ ...d, shots: [...d.shots, shot] }));
      set({ activeShotId: shot.id, playhead: totalDuration(get().scene.shots) - shot.duration });
      get().notify(`${tech.name} → ${cam.name} (${shot.duration} sn)`);
    },
    applyTemplate: (templateId, roomId) => {
      const { scene, selectedRoomId, selectedId } = get();
      const template = TEMPLATE_MAP[templateId];
      if (!template) return;
      const selected = findEntity(scene, selectedId);
      const room =
        scene.rooms.find((r) => r.id === (roomId ?? selectedRoomId)) ??
        (selected ? roomAt(scene, selected.position) : undefined) ??
        scene.rooms.find((r) => r.isSet && scene.props.some((p) => p.hero && roomAt(scene, p.position)?.id === r.id));
      if (!room) {
        get().notify('Önce bir oda seç.');
        return;
      }
      const { camera, shots } = buildTemplate(scene, template, room);
      if (!shots.length) return;
      const start = totalDuration(scene.shots);
      mutate((d) => ({ ...d, cameras: [...d.cameras, camera], shots: [...d.shots, ...shots] }));
      set({ activeShotId: shots[0].id, selectedId: camera.id, playhead: start });
      get().notify(`${template.name}: ${shots.length} shot · ${room.name}`);
    },
    addMotionLog: (log) => mutate((d) => ({ ...d, motionLogs: [...(d.motionLogs ?? []), log] })),
    removeMotionLog: (id) => mutate((d) => ({ ...d, motionLogs: (d.motionLogs ?? []).filter((l) => l.id !== id) })),
    shotFromLog: (id) => {
      const { scene } = get();
      const log = scene.motionLogs?.find((l) => l.id === id);
      const cam = log && scene.cameras.find((c) => c.id === log.cameraId);
      if (!log || !cam) {
        get().notify('Logun kamerası sahnede yok.');
        return;
      }
      const keyframes = bakeLog(log);
      if (keyframes.length < 1) return;
      const duration = Math.max(0.5, Math.round(logDuration(log) * 100) / 100);
      const shot: Shot = {
        id: uid('shot'),
        cameraId: cam.id,
        title: `${cam.name} · ${log.name}`,
        size: suggestSize(log.focalMm),
        move: 'static',
        amount: 0,
        duration,
        notes: `Gerçek kamera hareketi (${log.source === 'xr' ? 'WebXR 6DoF' : 'jiroskop'}, ${log.device}, ${log.samples.length} örnek).`,
        keyframes,
      };
      const start = totalDuration(scene.shots);
      mutate((d) => ({ ...d, shots: [...d.shots, shot] }));
      set({ activeShotId: shot.id, playhead: start, selectedId: cam.id });
      get().notify(`Shot eklendi: ${shot.title} (${duration} sn, ${keyframes.length} keyframe)`);
    },
    importMotionLogs: (logs) => {
      const { scene, selectedId } = get();
      const fallback = scene.cameras.find((c) => c.id === selectedId)?.id ?? scene.cameras[0]?.id;
      if (!fallback) return 0;
      const have = new Set((scene.motionLogs ?? []).map((l) => l.id));
      const add = logs
        .filter((l) => !have.has(l.id))
        .map((l) => (scene.cameras.some((c) => c.id === l.cameraId) ? l : { ...l, cameraId: fallback }));
      if (add.length) mutate((d) => ({ ...d, motionLogs: [...(d.motionLogs ?? []), ...add] }));
      return add.length;
    },
    removeShot: (id) => {
      mutate((d) => ({ ...d, shots: d.shots.filter((s) => s.id !== id) }));
      if (get().activeShotId === id) set({ activeShotId: null });
    },
    moveShot: (id, dir) =>
      mutate((d) => {
        const i = d.shots.findIndex((s) => s.id === id);
        const j = i + dir;
        if (i < 0 || j < 0 || j >= d.shots.length) return d;
        const shots = [...d.shots];
        [shots[i], shots[j]] = [shots[j], shots[i]];
        return { ...d, shots };
      }),

    autoRoom: (roomId) => {
      const { scene } = get();
      const room = scene.rooms.find((r) => r.id === roomId);
      if (!room) return;
      const { cameras, shots } = autoAngles(scene, roomId);
      if (!cameras.length) return;
      const oldCams = new Set(scene.cameras.filter((c) => c.auto && c.roomId === roomId).map((c) => c.id));
      mutate((d) => {
        const base: SceneDoc = {
          ...d,
          cameras: [...d.cameras.filter((c) => !oldCams.has(c.id)), ...cameras],
          shots: [...d.shots.filter((s) => !oldCams.has(s.cameraId)), ...shots],
          lights: d.lights.filter((l) => !l.rigFor || !oldCams.has(l.rigFor)),
        };
        return { ...base, lights: [...base.lights, ...threePoint(base, cameras[1])] };
      });
      set({ selectedId: cameras[1].id, activeShotId: shots[1].id });
      get().notify(`${room.code}: A/B/C kamera + 3 shot + 3-nokta ışık önerildi.`);
    },

    autoLights: (cameraId) => {
      const { scene } = get();
      const cam = scene.cameras.find((c) => c.id === cameraId);
      if (!cam) return;
      mutate((d) => ({ ...d, lights: [...d.lights.filter((l) => l.rigFor !== cameraId), ...threePoint(d, cam)] }));
      get().notify(`${cam.name}: key / fill / back yerleştirildi (${scene.settings.houseKelvin}K).`);
    },

    aimCamera: (cameraId) => {
      const { scene } = get();
      const cam = scene.cameras.find((c) => c.id === cameraId);
      if (!cam) return;
      const target = aimAtHero(scene, cam);
      if (!target) return;
      mutate((d) => ({ ...d, cameras: d.cameras.map((c) => (c.id === cameraId ? { ...c, target } : c)) }));
    },

    frameCamera: (cameraId, size) => {
      const { scene } = get();
      const cam = scene.cameras.find((c) => c.id === cameraId);
      if (!cam) return;
      const patch = frameForSize(scene, cam, size);
      mutate((d) => ({ ...d, cameras: d.cameras.map((c) => (c.id === cameraId ? { ...c, ...patch } : c)) }));
    },

    houseStandard: () => {
      mutate((d) => ({ ...d, lights: applyHouseStandard(d) }));
      const s = get().scene.settings;
      get().notify(`Işık standardı uygulandı: key/fill/back ${s.houseKelvin}K · practical ${s.practicalKelvin}K`);
    },

    play: (shotId) => {
      const { scene } = get();
      const shot = scene.shots.find((s) => s.id === shotId);
      if (!shot) return;
      const from = shotStart(scene.shots, shotId);
      set({ playing: { start: performance.now(), from, until: from + shot.duration }, playhead: from, activeShotId: shotId, selectedId: shot.cameraId });
    },
    playSequence: () => {
      const { scene, playhead } = get();
      const total = totalDuration(scene.shots);
      if (!total) return;
      const from = playhead >= total - 0.05 ? 0 : playhead;
      set({ playing: { start: performance.now(), from, until: total }, playhead: from });
    },
    stop: () => set({ playing: null }),
    setPlayhead: (t) => {
      const { scene, activeShotId } = get();
      const total = totalDuration(scene.shots);
      const pt = Math.max(0, Math.min(total, t));
      const hit = shotAt(scene.shots, pt);
      set({ playhead: pt, ...(hit && hit.shot.id !== activeShotId ? { activeShotId: hit.shot.id, selectedId: hit.shot.cameraId } : {}) });
    },
    setExportOpen: (v) => set({ exportOpen: v }),
    replaceShot: (shot) => mutate((d) => ({ ...d, shots: d.shots.map((s) => (s.id === shot.id ? shot : s)) }), false),

    splitAtPlayhead: () => {
      const { scene, playhead } = get();
      const hit = shotAt(scene.shots, playhead);
      if (!hit) return;
      const parts = splitShot(hit.shot, hit.local);
      if (!parts) {
        get().notify('Böl: playhead klibin içinde olmalı (kenarlardan en az 0,1 sn).');
        return;
      }
      mutate((d) => {
        const shots = [...d.shots];
        shots.splice(hit.index, 1, parts[0], parts[1]);
        return { ...d, shots };
      });
      set({ activeShotId: parts[1].id });
    },

    mergeWithNext: (shotId) => {
      const { scene } = get();
      const i = scene.shots.findIndex((s) => s.id === shotId);
      const a = scene.shots[i];
      const b = scene.shots[i + 1];
      if (!a || !b) {
        get().notify('Birleştir: sağında klip yok.');
        return;
      }
      const cam = scene.cameras.find((c) => c.id === a.cameraId);
      const merged = cam ? mergeShots(a, b, cam) : null;
      if (!merged) {
        get().notify('Sadece aynı kameranın art arda gelen klipleri birleştirilebilir.');
        return;
      }
      mutate((d) => {
        const shots = [...d.shots];
        shots.splice(i, 2, merged);
        return { ...d, shots };
      });
      set({ activeShotId: merged.id });
    },

    addKeyframe: () => {
      const { scene, playhead } = get();
      const hit = shotAt(scene.shots, playhead);
      if (!hit) {
        get().notify('Keyframe için önce bir shot gerekli.');
        return;
      }
      const cam = scene.cameras.find((c) => c.id === hit.shot.cameraId);
      if (!cam) return;
      const t = Math.round(hit.local * 100) / 100;
      const base = bakeKeys(hit.shot, cam);
      // First keyframe on a preset shot: keep the move's shape as baked keys, then add the camera's current pose.
      const keys = base.filter((k) => Math.abs(k.t - t) > 0.05);
      keys.push({ t, position: [...cam.position], target: [...cam.target], focalMm: cam.focalMm, rollDeg: cam.rollDeg ?? 0 });
      mutate((d) => ({
        ...d,
        shots: d.shots.map((s) => (s.id === hit.shot.id ? { ...s, keyframes: sortKeys(keys), move: 'static', amount: 0, range: undefined } : s)),
      }));
      get().notify(`Keyframe eklendi: ${cam.name} @ ${t.toFixed(2)} sn — kamerayı taşı, playhead'i kaydır, tekrar K.`);
    },

    removeKeyframe: (shotId, index) =>
      mutate((d) => ({
        ...d,
        shots: d.shots.map((s) => {
          if (s.id !== shotId || !s.keyframes) return s;
          const keys = sortKeys(s.keyframes).filter((_, i) => i !== index);
          return { ...s, keyframes: keys.length ? keys : undefined };
        }),
      })),

    goToKeyframe: (shotId, index) => {
      const { scene } = get();
      const shot = scene.shots.find((s) => s.id === shotId);
      const k = shot?.keyframes ? sortKeys(shot.keyframes)[index] : undefined;
      if (!shot || !k) return;
      mutate((d) => ({
        ...d,
        cameras: d.cameras.map((c) => (c.id === shot.cameraId ? { ...c, position: [...k.position], target: [...k.target], focalMm: k.focalMm, rollDeg: k.rollDeg ?? 0 } : c)),
      }));
      set({ playhead: shotStart(scene.shots, shotId) + k.t, activeShotId: shotId, selectedId: shot.cameraId });
    },

    clearKeyframes: (shotId) => {
      const { scene } = get();
      const shot = scene.shots.find((s) => s.id === shotId);
      const cam = shot && scene.cameras.find((c) => c.id === shot.cameraId);
      if (!shot || !cam) return;
      // Keep the camera where the shot started so the framing doesn't jump.
      const p = evalShot(shot, cam, 0);
      mutate((d) => ({
        ...d,
        cameras: d.cameras.map((c) => (c.id === cam.id ? { ...c, position: p.position, target: p.target, focalMm: p.focalMm, rollDeg: p.rollDeg } : c)),
        shots: d.shots.map((s) => (s.id === shotId ? { ...s, keyframes: undefined } : s)),
      }));
    },
  };
});

// Debounced autosave to localStorage.
let saveTimer: ReturnType<typeof setTimeout> | undefined;
useStore.subscribe((s, prev) => {
  if (s.scene === prev.scene) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(s.scene));
    } catch {
      /* quota / private mode */
    }
  }, 600);
});

export { createUgcHouse, emptyScene };

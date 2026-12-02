// src/types.ts
// Scene units: meters. Axes follow three.js: x = east, y = up, z = south (2D plan: x → right, z → down).

export type Vec3 = [number, number, number];

export type PropKind = 'box' | 'cylinder' | 'person' | 'wall' | 'preset';

export interface PropEntity {
  id: string;
  type: 'prop';
  name: string;
  kind: PropKind;
  /** Center of the bounding box. */
  position: Vec3;
  /** Rotation around Y in radians (three.js convention). */
  rotationY: number;
  /** Width (x), height (y), depth (z). */
  size: Vec3;
  /** Main subject of the room — auto camera A/B aim here. */
  hero?: boolean;
  /** Library preset id when kind === 'preset'. */
  preset?: string;
  /** Layer id (see SceneDoc.layers). */
  layer?: string;
  /** Detail focus — auto camera C (overhead/insert) aims here. */
  detail?: boolean;
  locked?: boolean;
}

export type Aspect = '9:16' | '16:9' | '1:1' | '4:5';

export interface CameraEntity {
  id: string;
  type: 'camera';
  name: string;
  position: Vec3;
  target: Vec3;
  /** Full-frame equivalent focal length. */
  focalMm: number;
  aspect: Aspect;
  /** Roll around the view axis in degrees; positive = clockwise as the operator sees it (Dutch angle). Default 0. */
  rollDeg?: number;
  roomId?: string;
  /** Created by an auto tool (replaced on re-run). */
  auto?: boolean;
}

export type LightRole = 'key' | 'fill' | 'back' | 'practical';

export interface LightEntity {
  id: string;
  type: 'light';
  name: string;
  role: LightRole;
  position: Vec3;
  target: Vec3;
  kelvin: number;
  /** 0–3, relative. */
  intensity: number;
  roomId?: string;
  /** Camera id this rig was generated for (3-point tool). */
  rigFor?: string;
}

export type Entity = PropEntity | CameraEntity | LightEntity;

export interface WallHeights {
  n: number;
  s: number;
  e: number;
  w: number;
}

export interface Room {
  id: string;
  code: string;
  name: string;
  /** [x, z, width, depth] in meters. */
  rect: [number, number, number, number];
  isSet: boolean;
  /** Wall height per side (0 = open side). */
  walls: WallHeights;
}

export type ShotSize = 'EWS' | 'WS' | 'MS' | 'MCU' | 'CU' | 'ECU' | 'INSERT' | 'OVERHEAD';

export type CameraMove =
  | 'static'
  | 'dolly-in'
  | 'dolly-out'
  | 'truck-left'
  | 'truck-right'
  | 'pan-left'
  | 'pan-right'
  | 'orbit-left'
  | 'orbit-right'
  | 'crane-up'
  | 'crane-down';

/** Camera keyframe inside a shot; t = seconds from the shot start. */
export interface CamKey {
  t: number;
  position: Vec3;
  target: Vec3;
  focalMm: number;
  /** Roll in degrees (see CameraEntity.rollDeg). Default 0. */
  rollDeg?: number;
}

export interface Shot {
  id: string;
  cameraId: string;
  title: string;
  size: ShotSize;
  move: CameraMove;
  /** Meters for dolly/truck/crane, degrees for pan/orbit. */
  amount: number;
  /** Seconds. */
  duration: number;
  notes: string;
  /** Trimmed window of the preset move, normalized [0, 1]. Default [0, 1]. */
  range?: [number, number];
  /** When present (≥ 1), keyframes drive the camera instead of the preset move. */
  keyframes?: CamKey[];
}

export interface SceneSettings {
  houseKelvin: number;
  practicalKelvin: number;
  wallHeight: number;
  /** Grid snap in meters (0 = off). */
  snap: number;
}

export interface Layer {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  /** Built-in layers cannot be deleted. */
  builtin?: boolean;
}

/** One phone pose sample: raw device data plus the camera pose it produced. */
export interface MotionSample {
  /** Seconds since the log started. */
  t: number;
  /** Device quaternion [x, y, z, w] in the log's source frame. */
  q: [number, number, number, number];
  /** Device position in metres ('xr' source only). */
  p?: Vec3;
  position: Vec3;
  target: Vec3;
  rollDeg: number;
}

/** A recorded real-camera move from a phone (gyroscope or WebXR), bound to a scene camera. */
export interface MotionLog {
  id: string;
  name: string;
  cameraId: string;
  /** 'earth' = DeviceOrientation (rotation only), 'xr' = WebXR 6DoF. */
  source: 'earth' | 'xr';
  device: string;
  /** ISO time the recording started. */
  recordedAt: string;
  focalMm: number;
  samples: MotionSample[];
}

export interface SceneDoc {
  id: string;
  name: string;
  version: 1;
  rooms: Room[];
  props: PropEntity[];
  cameras: CameraEntity[];
  lights: LightEntity[];
  shots: Shot[];
  /** Optional for files saved before layers existed. */
  layers?: Layer[];
  settings: SceneSettings;
  updatedAt: string;
  /** Phone camera moves recorded for this scene (optional for older files). */
  motionLogs?: MotionLog[];
}

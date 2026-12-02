// data/types.ts
// Type contract for data/ugc-house.json — the single source of truth the
// blocking studio (2D/3D previz) reads to build scenes, camera marks and shot lists.

export type Meters = number;
export type SetCode = 'SL' | 'MT' | 'YM' | 'BL' | 'GR' | 'FS' | 'CL' | 'YT' | 'VN';
export type AngleLetter = 'A' | 'B' | 'C';
export type ShotType = 'wide' | 'medium' | 'detail';
export type SprintId = 'S0' | 'S1' | 'S2' | 'S3' | 'S4';

export interface Rect {
  x: Meters;
  y: Meters;
  w: Meters;
  h: Meters;
}

export interface Point2D {
  x: Meters;
  y: Meters;
}

export interface CameraAngle {
  id: `${SetCode}-${AngleLetter}`;
  letter: AngleLetter;
  shot: ShotType;
  description: string;
  /** null when overhead or not specified in the Set Bible */
  heightCm: number | null;
  lensMm35Equiv: number;
  overhead: boolean;
  /** Approximate floor tape mark, in house coordinates */
  floorMark: Point2D;
}

export interface RoomLight {
  key: string;
  fill: string | null;
  practical: string | null;
  keyKelvin: 4300;
  practicalKelvin: 2700;
}

/** Wall height per side in meters; 0 = open side, omitted = full wall height. */
export interface WallSides {
  n?: Meters;
  s?: Meters;
  e?: Meters;
  w?: Meters;
}

export interface Room {
  code: SetCode;
  name: string;
  nameEn: string;
  areaM2: number;
  group: 'living' | 'transition' | 'studio' | 'private';
  mvpSprint: SprintId;
  rect: Rect;
  useCases: string[];
  heroObjects: string[];
  light: RoomLight;
  aiPrompt: string;
  angles: CameraAngle[];
  shootWindows?: string[];
  notes?: string[];
  walls?: WallSides;
}

export interface PaletteColor {
  id: 'sand' | 'linen' | 'oak' | 'sage' | 'anthracite';
  name: string;
  hex: string;
  use: string;
}

export interface UtilityZone {
  code: string;
  name: string;
  rect: Rect;
  areaM2?: number;
  note?: string;
  walls?: WallSides;
}

/** Room or utility zone a placed item belongs to. */
export type PlaceCode = SetCode | 'PD' | 'TK' | 'KR';

/**
 * A prop placed in the house. x/y are plan coordinates (meters, same frame as Rect);
 * the vertical position comes from the preset's mount unless centerHeightM is given.
 * Either `preset` (studio prop library id) or `kind` (basic primitive + size) is set.
 */
export interface SetProp {
  room: PlaceCode;
  preset?: string;
  kind?: 'box' | 'cylinder' | 'person' | 'wall';
  name?: string;
  x: Meters;
  y: Meters;
  /** Explicit height of the prop's center above the floor. */
  centerHeightM?: Meters;
  /** [width, height, depth] in meters; required for `kind`, overrides the preset size otherwise. */
  size?: [Meters, Meters, Meters];
  /** Rotation around the vertical axis, degrees. */
  rotationDeg?: number;
  /** Main subject of the set (auto cameras aim here). */
  hero?: boolean;
  /** Detail subject (C / overhead cameras aim here). */
  detail?: boolean;
  /** Studio layer id override. */
  layer?: string;
}

/** A practical lamp (2700K, in frame) placed in the house. */
export interface SetPractical {
  room: PlaceCode;
  name: string;
  x: Meters;
  y: Meters;
  heightM: Meters;
  /** 0–1 relative intensity. */
  intensity: number;
}

export interface UgcHouse {
  $schema?: string;
  version: string;
  source: { name: string; artifact: string; date: string };
  units: { length: 'm'; origin: string; pxPerMeterInSource: number; wallHeightM: Meters };
  house: {
    name: string;
    totalAreaM2: number;
    bounds: { w: Meters; h: Meters };
    concept: string[];
    utilityZones: UtilityZone[];
  };
  palette: PaletteColor[];
  materials: { id: string; name: string; note: string }[];
  lightStandard: {
    kelvin: { practical: number; key: number; fill: number; daylight: number };
    keyFill: string;
    practical: string;
    window: string;
    ceiling: string;
    camera: {
      whiteBalanceK: number;
      autoWB: boolean;
      aspect: '9:16';
      resolution: string;
      fps: number;
      shutter: string;
    };
    shootScene: string[];
  };
  angleSystem: Record<AngleLetter, { shot: ShotType; heightCm: number | null; lensMm35Equiv: number }>;
  rooms: Room[];
  props: SetProp[];
  practicals: SetPractical[];
  continuityMatrix: Record<string, SetCode[]>;
  resetRitual: { maxMinutes: number; steps: string[] };
  safety: { physical: string[]; brandSafe: string[]; kvkk: string[]; gateRule: string };
  sprints: { id: SprintId; weeks: number; title: string; done: string }[];
}

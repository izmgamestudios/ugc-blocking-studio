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
}

export interface UgcHouse {
  $schema?: string;
  version: string;
  source: { name: string; artifact: string; date: string };
  units: { length: 'm'; origin: string; pxPerMeterInSource: number };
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
  continuityMatrix: Record<string, SetCode[]>;
  resetRitual: { maxMinutes: number; steps: string[] };
  safety: { physical: string[]; brandSafe: string[]; kvkk: string[]; gateRule: string };
  sprints: { id: SprintId; weeks: number; title: string; done: string }[];
}

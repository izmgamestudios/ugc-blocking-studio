// src/lib/templates.ts
// Shot-sequence templates for UGC formats, built from the technique library (src/lib/techniques.ts).
import type { CameraEntity, Room, SceneDoc, Shot, Vec3 } from '../types';
import { uid } from './math';
import { detailOfRoom, heroOfRoom, subjectPoint } from './auto';
import { clampToRoom, roomAt, roomCenter } from './scene';
import { cite, TECHNIQUE_MAP, type RecipeCtx, type Technique } from './techniques';

export interface TemplateStep {
  technique: string;
  title: string;
  /** Aim at the room's hero (person/main prop) or its detail prop. */
  subject: 'hero' | 'detail';
  duration?: number;
}

export interface ShotTemplate {
  id: string;
  /** Two-letter code used in the generated camera name (e.g. MT-HK). */
  code: string;
  name: string;
  description: string;
  steps: TemplateStep[];
}

export const TEMPLATES: ShotTemplate[] = [
  {
    id: 'hook-demo-cta',
    code: 'HK',
    name: 'Hook → Demo → CTA',
    description: 'Klasik 15 sn UGC reklam akışı: şok zoom ile durdur, anlat, detay göster, geri çekilerek bitir.',
    steps: [
      { technique: 'crash-zoom', title: 'Hook — ürüne şok zoom', subject: 'detail' },
      { technique: 'character-dolly', title: 'Demo — creator anlatır', subject: 'hero' },
      { technique: 'scan', title: 'Kanıt — ürünü tara', subject: 'detail' },
      { technique: 'reveal-out', title: 'CTA — geri çekil, seti göster', subject: 'hero' },
    ],
  },
  {
    id: 'product-reveal',
    code: 'RV',
    name: 'Ürün reveal',
    description: 'Engelin arkasından keşif, önden tepeye vinç, aşırı yakın planla imza kare.',
    steps: [
      { technique: 'discovery', title: 'Keşif — engelin arkasından', subject: 'detail' },
      { technique: 'front-to-top', title: 'Önden tepeye', subject: 'detail' },
      { technique: 'ecu', title: 'İmza kare — aşırı yakın', subject: 'detail' },
    ],
  },
  {
    id: 'cut-in',
    code: 'CI',
    name: 'Zoom In’e Kesme (3 adım)',
    description: 'Aynı eksende genel → orta → yakın: ürünü üç kesmede büyüt.',
    steps: [
      { technique: 'dolly', title: 'Genel — mekan', subject: 'hero', duration: 2 },
      { technique: 'pan', title: 'Orta — konuya yerleş', subject: 'hero', duration: 2 },
      { technique: 'ecu', title: 'Yakın — detay', subject: 'detail', duration: 2 },
    ],
  },
  {
    id: 'room-tour',
    code: 'TR',
    name: 'Set turu (plan sekans)',
    description: 'Tek akışta set turu, vinçle açılış ve orbit ile kapanış.',
    steps: [
      { technique: 'crane-reveal', title: 'Açılış — vinçle mekan', subject: 'hero' },
      { technique: 'long-take', title: 'Tur — tek çekim', subject: 'hero' },
      { technique: 'orbit', title: 'Kapanış — hero etrafında', subject: 'detail' },
    ],
  },
  {
    id: 'routine-montage',
    code: 'MN',
    name: 'Rutin montajı',
    description: 'Müzikle kesilecek kısa planlar: kuş bakışı, POV, tilt, alt açı.',
    steps: [
      { technique: 'birds-eye', title: 'Flat-lay — kuş bakışı', subject: 'detail', duration: 1.5 },
      { technique: 'pov', title: 'POV — eller', subject: 'detail', duration: 1.5 },
      { technique: 'tilt', title: 'Tilt — ürün boyunca', subject: 'detail', duration: 1.5 },
      { technique: 'low-angle', title: 'Kahraman — alt açı', subject: 'detail', duration: 1.5 },
    ],
  },
];

export const TEMPLATE_MAP: Record<string, ShotTemplate> = Object.fromEntries(TEMPLATES.map((t) => [t.id, t]));

const MAX_Y_CLEARANCE = 0.15;

/** A shot on `cam` whose keyframes perform `tech` (the camera entity itself is not moved). */
export function techniqueShot(tech: Technique, cam: CameraEntity, doc: SceneDoc, title?: string, duration?: number): Shot | null {
  if (!tech.recipe) return null;
  const ctx: RecipeCtx = {
    position: cam.position,
    target: cam.target,
    focalMm: cam.focalMm,
    aspect: cam.aspect,
    maxY: doc.settings.wallHeight - MAX_Y_CLEARANCE,
  };
  const r = tech.recipe(ctx);
  // Keep every keyframe inside the camera's room so a wide recipe never shoots through a wall.
  const room = doc.rooms.find((x) => x.id === cam.roomId) ?? roomAt(doc, cam.position);
  const inside = (p: Vec3): Vec3 => (room ? clampToRoom(room, p, 0.2) : p);
  const scaleT = duration && r.duration > 0 ? duration / r.duration : 1;
  return {
    id: uid('shot'),
    cameraId: cam.id,
    title: title ?? `${cam.name} — ${tech.name}`,
    size: r.size,
    move: r.move,
    amount: 0,
    duration: Number((r.duration * scaleT).toFixed(2)),
    notes: `${tech.ugc} (${cite(tech)})`,
    keyframes: r.keyframes.map((k) => ({ ...k, position: inside(k.position), t: Number((k.t * scaleT).toFixed(3)) })),
  };
}

/** Builds one camera plus one keyframed shot per template step for a room. */
export function buildTemplate(doc: SceneDoc, template: ShotTemplate, room: Room): { camera: CameraEntity; shots: Shot[] } {
  const hero = heroOfRoom(doc, room);
  const detail = detailOfRoom(doc, room) ?? hero;
  const heroPt: Vec3 = hero ? subjectPoint(hero) : roomCenter(room, 0.9);
  const detailPt: Vec3 = detail ? subjectPoint(detail) : heroPt;
  // Start from the room's B camera direction when it exists, else from the room center toward the hero.
  const bCam = doc.cameras.find((c) => c.roomId === room.id && c.name.endsWith('-B'));
  const center = roomCenter(room, 1.5);
  const from: Vec3 = bCam ? bCam.position : center;

  const camera: CameraEntity = {
    id: uid('cam'),
    type: 'camera',
    name: `${room.code}-${template.code}`,
    position: from,
    target: heroPt,
    focalMm: 35,
    aspect: '9:16',
    roomId: room.id,
  };

  const shots: Shot[] = [];
  for (const step of template.steps) {
    const tech = TECHNIQUE_MAP[step.technique];
    if (!tech) continue;
    const aim = step.subject === 'detail' ? detailPt : heroPt;
    const shot = techniqueShot(tech, { ...camera, target: aim }, doc, `${template.name} · ${step.title}`, step.duration);
    if (shot) shots.push(shot);
  }
  const first = shots[0]?.keyframes?.[0];
  return { camera: first ? { ...camera, position: first.position, target: first.target, focalMm: first.focalMm } : camera, shots };
}

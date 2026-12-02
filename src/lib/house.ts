// src/lib/house.ts
// Typed access to the Set Bible data plus the pure geometry helpers the
// floor plan and (later) the 3D view share.

import raw from '../../data/ugc-house.json';
import type { CameraAngle, Point2D, Rect, Room, SetCode, SprintId, UgcHouse } from '../../data/types';

export const house = raw as UgcHouse;

/** Sets the previz app currently supports (house sprint S1 = MVP). */
export const ACTIVE_SPRINTS: readonly SprintId[] = ['S1'];

export function isActiveRoom(room: Room, sprints: readonly SprintId[] = ACTIVE_SPRINTS): boolean {
  return sprints.includes(room.mvpSprint);
}

export function activeRooms(data: UgcHouse = house, sprints: readonly SprintId[] = ACTIVE_SPRINTS): Room[] {
  return data.rooms.filter((r) => isActiveRoom(r, sprints));
}

export function findRoom(code: SetCode, data: UgcHouse = house): Room | undefined {
  return data.rooms.find((r) => r.code === code);
}

export function findAngle(id: CameraAngle['id'], data: UgcHouse = house): { room: Room; angle: CameraAngle } | undefined {
  for (const room of data.rooms) {
    const angle = room.angles.find((a) => a.id === id);
    if (angle) return { room, angle };
  }
  return undefined;
}

export function rectCenter(r: Rect): Point2D {
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
}

export function rectArea(r: Rect): number {
  return r.w * r.h;
}

export function containsPoint(r: Rect, p: Point2D): boolean {
  return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
}

// 35mm full-frame diagonal (36 × 24 mm).
const FULL_FRAME_DIAGONAL_MM = Math.hypot(36, 24);
// Short side of a 9:16 frame that shares the full-frame diagonal.
const VERTICAL_916_SHORT_SIDE_MM = (FULL_FRAME_DIAGONAL_MM * 9) / Math.hypot(9, 16);

const toDeg = (rad: number) => (rad * 180) / Math.PI;

/** Diagonal field of view in degrees for a 35mm-equivalent focal length. */
export function diagonalFovDeg(lensMm35Equiv: number): number {
  return toDeg(2 * Math.atan(FULL_FRAME_DIAGONAL_MM / (2 * lensMm35Equiv)));
}

/** Horizontal field of view in degrees for a vertical 9:16 frame. */
export function horizontalFov916Deg(lensMm35Equiv: number): number {
  return toDeg(2 * Math.atan(VERTICAL_916_SHORT_SIDE_MM / (2 * lensMm35Equiv)));
}

/**
 * The Set Bible gives floor marks but no camera heading. Until real headings
 * are measured (house sprint S0), aim each camera at its room's center.
 */
export function defaultHeadingRad(room: Room, angle: CameraAngle): number {
  const c = rectCenter(room.rect);
  return Math.atan2(c.y - angle.floorMark.y, c.x - angle.floorMark.x);
}

/** SVG path for a top-down FOV wedge, in meters. */
export function fovWedgePath(origin: Point2D, headingRad: number, fovDeg: number, length: number): string {
  const half = ((fovDeg / 2) * Math.PI) / 180;
  const a = { x: origin.x + Math.cos(headingRad - half) * length, y: origin.y + Math.sin(headingRad - half) * length };
  const b = { x: origin.x + Math.cos(headingRad + half) * length, y: origin.y + Math.sin(headingRad + half) * length };
  const f = (n: number) => n.toFixed(3);
  return `M${f(origin.x)} ${f(origin.y)} L${f(a.x)} ${f(a.y)} A${f(length)} ${f(length)} 0 0 1 ${f(b.x)} ${f(b.y)} Z`;
}

export function paletteHex(id: 'sand' | 'linen' | 'oak' | 'sage' | 'anthracite', data: UgcHouse = house): string {
  const color = data.palette.find((p) => p.id === id);
  if (!color) throw new Error(`Palette color "${id}" missing from ugc-house.json`);
  return color.hex;
}

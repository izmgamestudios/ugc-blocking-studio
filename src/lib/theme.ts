// src/lib/theme.ts
// Canvas/WebGL colors that cannot read CSS custom properties (SVG attributes, three.js materials).
// Names mirror the UGC Blocking Studio design system tokens; keep in sync with src/styles.css.

export const ACCENT = '#f5a524'; // --accent: selection in 2D plan and 3D greybox
export const KEYFRAME = '#ffd166'; // --keyframe: active camera, keyframe diamonds, light aims
export const PAPER = '#f4f1ea'; // --paper-sketch: sketch-mode background (viewport, camera, storyboard)

/**
 * Timeline / shot-list lane colors, cycled by shot number. Clip labels are white, so every lane
 * must keep ≥ 4.5:1 against #ffffff (clip-8 was #8c7a4b at 4.2:1; now #7e6e44 at 5.0:1).
 */
export const CLIP_COLORS = ['#4b6a8c', '#6b5a8c', '#3f7a6c', '#8c6a4b', '#7a4b5f', '#5c7a3f', '#4b7a8c', '#7e6e44'] as const;

/** 3D greybox (non-sketch) palette. */
export const GREYBOX = {
  viewportBg: '#26282c',
  cameraBg: '#3a3c40',
  gridMajor: '#4a4d52',
  gridMinor: '#34373b',
  floorSet: '#7a7a7a',
  floorOther: '#666666',
  floorSelected: '#6b5a3a',
  surface: '#9d9d9d',
  wall: '#b4b4b4',
  edge: '#5d5d5d',
  hero: '#8f9f8a',
} as const;

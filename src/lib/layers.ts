// src/lib/layers.ts
import type { Entity, Layer, SceneDoc } from '../types';

export const ROOMS_LAYER = '__rooms';
export const CAMERAS_LAYER = '__cameras';
export const LIGHTS_LAYER = '__lights';
export const DEFAULT_PROP_LAYER = 'genel';

export const DEFAULT_LAYERS: Layer[] = [
  { id: ROOMS_LAYER, name: 'Odalar & duvarlar', visible: true, locked: false, builtin: true },
  { id: 'mimari', name: 'Mimari (kapı, pencere)', visible: true, locked: false, builtin: true },
  { id: 'mobilya', name: 'Mobilya', visible: true, locked: false, builtin: true },
  { id: 'dekor', name: 'Dekor', visible: true, locked: false, builtin: true },
  { id: 'aydinlatma', name: 'Aydınlatma objeleri', visible: true, locked: false, builtin: true },
  { id: 'studyo', name: 'Stüdyo ekipmanı', visible: true, locked: false, builtin: true },
  { id: DEFAULT_PROP_LAYER, name: 'Genel', visible: true, locked: false, builtin: true },
  { id: CAMERAS_LAYER, name: 'Kameralar', visible: true, locked: false, builtin: true },
  { id: LIGHTS_LAYER, name: 'Işıklar', visible: true, locked: false, builtin: true },
];

export const SYSTEM_LAYERS = new Set([ROOMS_LAYER, CAMERAS_LAYER, LIGHTS_LAYER]);

export function getLayers(doc: SceneDoc): Layer[] {
  const list = doc.layers ?? [];
  const have = new Set(list.map((l) => l.id));
  return [...list, ...DEFAULT_LAYERS.filter((l) => !have.has(l.id))];
}

export function layerOf(e: Entity): string {
  if (e.type === 'camera') return CAMERAS_LAYER;
  if (e.type === 'light') return LIGHTS_LAYER;
  return e.layer ?? DEFAULT_PROP_LAYER;
}

export function layerState(doc: SceneDoc, id: string): { visible: boolean; locked: boolean } {
  const l = getLayers(doc).find((x) => x.id === id);
  return { visible: l?.visible ?? true, locked: l?.locked ?? false };
}

export const isVisible = (doc: SceneDoc, e: Entity): boolean => layerState(doc, layerOf(e)).visible;
export const isEditable = (doc: SceneDoc, e: Entity): boolean =>
  !layerState(doc, layerOf(e)).locked && !(e.type === 'prop' && e.locked);

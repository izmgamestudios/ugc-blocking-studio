// src/lib/registry.ts
// Editor viewport objects keyed by entity id — lets the transform gizmo attach to whatever is selected.
import type { Object3D } from 'three';

export const objectRegistry = new Map<string, Object3D>();

export function registerRef(id: string, enabled: boolean) {
  return (o: Object3D | null) => {
    if (!enabled) return;
    if (o) objectRegistry.set(id, o);
    else if (objectRegistry.get(id)) objectRegistry.delete(id);
  };
}

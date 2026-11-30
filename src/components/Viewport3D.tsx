// src/components/Viewport3D.tsx
import { useEffect, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { GizmoHelper, GizmoViewport, OrbitControls, TransformControls } from '@react-three/drei';
import { useStore } from '../store';
import { SceneContent } from './SceneContent';
import { objectRegistry } from '../lib/registry';
import { findEntity, sceneBounds } from '../lib/scene';
import { roundTo } from '../lib/math';
import type { Vec3 } from '../types';

function SelectionGizmo() {
  const id = useStore((s) => s.selectedId);
  const mode = useStore((s) => s.transformMode);
  const entity = useStore((s) => findEntity(s.scene, s.selectedId));
  const snap = useStore((s) => s.scene.settings.snap);
  const [, force] = useState(0);
  // The selected object registers during commit; re-render once so the gizmo can attach.
  useEffect(() => {
    const raf = requestAnimationFrame(() => force((n) => n + 1));
    return () => cancelAnimationFrame(raf);
  }, [id]);

  const obj = id ? objectRegistry.get(id) : undefined;
  if (!entity || !obj || (entity.type === 'prop' && entity.locked)) return null;
  const m = entity.type === 'prop' ? mode : 'translate';

  const onChange = () => {
    const s = useStore.getState();
    const p = obj.position;
    const pos: Vec3 = [roundTo(p.x, snap), Math.max(0, roundTo(p.y, snap)), roundTo(p.z, snap)];
    if (entity.type === 'prop') {
      if (m === 'rotate') s.updateProp(entity.id, { rotationY: obj.rotation.y });
      else s.updateProp(entity.id, { position: pos });
    } else if (entity.type === 'camera') s.updateCamera(entity.id, { position: pos });
    else s.updateLight(entity.id, { position: pos });
  };

  return (
    <TransformControls
      object={obj}
      mode={m}
      size={0.75}
      showX={m === 'translate'}
      showZ={m === 'translate'}
      showY
      translationSnap={snap > 0 ? snap : null}
      rotationSnap={Math.PI / 24}
      onMouseDown={() => useStore.getState().checkpoint()}
      onObjectChange={onChange}
    />
  );
}

export function Viewport3D() {
  const sketch = useStore((s) => s.editorSketch);
  const bounds = useStore((s) => sceneBounds(s.scene).join(','));
  const [bx, bz, bw, bd] = bounds.split(',').map(Number);
  const center: Vec3 = [bx + bw / 2, 0, bz + bd / 2];
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ position: [center[0] - 2, Math.max(bw, bd) * 0.95, center[2] + Math.max(bw, bd) * 0.85], fov: 45, near: 0.05, far: 300 }}
      onPointerMissed={() => {
        const s = useStore.getState();
        s.select(null);
      }}
    >
      <color attach="background" args={[sketch ? '#f4f1ea' : '#26282c']} />
      <SceneContent editor sketch={sketch} />
      <gridHelper args={[60, 60, '#4a4d52', '#34373b']} position={[center[0], -0.025, center[2]]} />
      <OrbitControls makeDefault target={center} maxPolarAngle={Math.PI / 2 - 0.02} />
      <SelectionGizmo />
      <GizmoHelper alignment="bottom-right" margin={[56, 56]}>
        <GizmoViewport labelColor="white" axisHeadScale={0.9} />
      </GizmoHelper>
    </Canvas>
  );
}

// src/components/Viewport3D.tsx
import { useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { GizmoHelper, GizmoViewport, OrbitControls, TransformControls } from '@react-three/drei';
import { useStore } from '../store';
import { SceneContent } from './SceneContent';
import { objectRegistry } from '../lib/registry';
import { findEntity, sceneBounds } from '../lib/scene';
import { isEditable, isVisible } from '../lib/layers';
import { roundTo } from '../lib/math';
import type { Vec3 } from '../types';
import { GREYBOX, PAPER } from '../lib/theme';

function SelectionGizmo() {
  const id = useStore((s) => s.selectedId);
  const mode = useStore((s) => s.transformMode);
  const entity = useStore((s) => findEntity(s.scene, s.selectedId));
  const snap = useStore((s) => s.scene.settings.snap);
  const editable = useStore((s) => {
    const e = findEntity(s.scene, s.selectedId);
    return e ? isEditable(s.scene, e) && isVisible(s.scene, e) : false;
  });
  const scaleBase = useRef<{ size: Vec3; grounded: boolean } | null>(null);
  const [, force] = useState(0);
  // The selected object registers during commit; re-render once so the gizmo can attach.
  useEffect(() => {
    const raf = requestAnimationFrame(() => force((n) => n + 1));
    return () => cancelAnimationFrame(raf);
  }, [id]);

  const obj = id ? objectRegistry.get(id) : undefined;
  let root = obj;
  while (root?.parent) root = root.parent;
  const attached = !!root && (root as { isScene?: boolean }).isScene === true;
  if (!entity || !obj || !editable || !attached) return null;
  const m = entity.type === 'prop' ? mode : 'translate';

  const onChange = () => {
    const s = useStore.getState();
    const p = obj.position;
    const pos: Vec3 = [roundTo(p.x, snap), Math.max(0, roundTo(p.y, snap)), roundTo(p.z, snap)];
    if (entity.type === 'prop') {
      if (m === 'scale') return; // committed on mouse up (see onUp)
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
      showX={m !== 'rotate'}
      showZ={m !== 'rotate'}
      showY
      translationSnap={snap > 0 ? snap : null}
      rotationSnap={Math.PI / 24}
      onMouseDown={() => {
        const st = useStore.getState();
        st.checkpoint();
        // Editing a camera edits the camera object, not the shot pose drawn in Shot follow mode.
        if (entity.type === 'camera') {
          if (st.playing) st.stop();
          if (st.follow === 'shot') st.setFollow('camera');
        }
        if (entity.type === 'prop') {
          scaleBase.current = { size: [...entity.size], grounded: Math.abs(entity.position[1] - entity.size[1] / 2) < 0.02 };
        }
      }}
      onMouseUp={() => {
        if (m !== 'scale' || entity.type !== 'prop' || !scaleBase.current) return;
        const b = scaleBase.current;
        const k = obj.scale;
        const size: Vec3 = [Math.max(0.01, b.size[0] * k.x), Math.max(0.01, b.size[1] * k.y), Math.max(0.01, b.size[2] * k.z)].map((v) => roundTo(v, 0.01)) as Vec3;
        obj.scale.set(1, 1, 1);
        const y = b.grounded ? size[1] / 2 : obj.position.y;
        useStore.getState().commitScale(entity.id, size, [obj.position.x, y, obj.position.z]);
        scaleBase.current = null;
      }}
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
      <color attach="background" args={[sketch ? PAPER : GREYBOX.viewportBg]} />
      <SceneContent editor sketch={sketch} />
      <gridHelper args={[60, 60, GREYBOX.gridMajor, GREYBOX.gridMinor]} position={[center[0], -0.025, center[2]]} />
      <OrbitControls makeDefault target={center} maxPolarAngle={Math.PI / 2 - 0.02} />
      <SelectionGizmo />
      <GizmoHelper alignment="bottom-right" margin={[56, 56]}>
        <GizmoViewport labelColor="white" axisHeadScale={0.9} />
      </GizmoHelper>
    </Canvas>
  );
}

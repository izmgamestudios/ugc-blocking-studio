// src/components/SceneContent.tsx
// Shared low-poly scene graph: rendered by the editor viewport (with gizmos) and the camera view (clean).
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Edges, Line } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import { useStore } from '../store';
import { posedCameras } from '../lib/view';
import { trackedPoses, useTracking, type Track } from '../motion/tracking';

const EMPTY_TRACKS: Record<string, Track> = {};
import type { CameraEntity, LightEntity, PropEntity, Room } from '../types';
import { kelvinToHex } from '../lib/kelvin';
import { aspectRatio, vFovRad } from '../lib/lens';
import { registerRef } from '../lib/registry';
import { PRESET_MAP, type PresetPart } from '../lib/library';
import { isEditable, isVisible, layerState, ROOMS_LAYER } from '../lib/layers';
import { ACCENT } from '../lib/theme';

const SELECT = ACCENT;

const TOON_RAMP = (() => {
  const t = new THREE.DataTexture(new Uint8Array([110, 185, 255]), 3, 1, THREE.RedFormat);
  t.minFilter = THREE.NearestFilter;
  t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
})();

interface Look {
  sketch: boolean;
  editor: boolean;
}

function Surface({ sketch, color, selected }: { sketch: boolean; color?: string; selected?: boolean }) {
  if (sketch) return <meshToonMaterial color={selected ? '#ffd28a' : (color ?? '#f3f0ea')} gradientMap={TOON_RAMP} />;
  return <meshStandardMaterial color={selected ? SELECT : (color ?? '#9d9d9d')} roughness={0.92} metalness={0} />;
}

const edgeColor = (sketch: boolean) => (sketch ? '#2b2b2b' : '#5d5d5d');

const TONE_GREY: Record<NonNullable<PresetPart['tone']>, string> = { light: '#b9b9b9', dark: '#6f6f6f', accent: '#8f9f8a' };
const TONE_SKETCH: Record<NonNullable<PresetPart['tone']>, string> = { light: '#fbfaf7', dark: '#d9d4ca', accent: '#e6ebe2' };

function PresetParts({ p, sketch, selected }: { p: PropEntity; sketch: boolean; selected: boolean }) {
  const pr = p.preset ? PRESET_MAP[p.preset] : undefined;
  if (!pr) return null;
  const [W, H, D] = p.size;
  return (
    <>
      {pr.parts.map((part, i) => {
        const pos: [number, number, number] = [part.pos[0] * W, part.pos[1] * H, part.pos[2] * D];
        const sx = part.size[0] * W;
        const sy = part.size[1] * H;
        const sz = part.size[2] * D;
        const color = part.tone ? (sketch ? TONE_SKETCH : TONE_GREY)[part.tone] : undefined;
        if (part.shape === 'cyl') {
          const axis = part.axis ?? 'y';
          // Unit cylinder along Y, rotated to its axis; scale is applied before rotation.
          const rot: [number, number, number] = axis === 'x' ? [0, 0, Math.PI / 2] : axis === 'z' ? [Math.PI / 2, 0, 0] : [0, 0, 0];
          const scl: [number, number, number] = axis === 'x' ? [sy, sx, sz] : axis === 'z' ? [sx, sz, sy] : [sx, sy, sz];
          return (
            <mesh key={i} position={pos} rotation={rot} scale={scl} castShadow receiveShadow>
              <cylinderGeometry args={[0.5, 0.5, 1, 14]} />
              <Surface sketch={sketch} selected={selected} color={color} />
              <Edges threshold={25} color={edgeColor(sketch)} />
            </mesh>
          );
        }
        if (part.shape === 'sphere') {
          return (
            <mesh key={i} position={pos} scale={[sx, sy, sz]} castShadow receiveShadow>
              <icosahedronGeometry args={[0.5, 1]} />
              <Surface sketch={sketch} selected={selected} color={color} />
              <Edges threshold={25} color={edgeColor(sketch)} />
            </mesh>
          );
        }
        return (
          <mesh key={i} position={pos} scale={[sx, sy, sz]} castShadow receiveShadow>
            <boxGeometry args={[1, 1, 1]} />
            <Surface sketch={sketch} selected={selected} color={color} />
            <Edges threshold={15} color={edgeColor(sketch)} />
          </mesh>
        );
      })}
    </>
  );
}

function PropMesh({ p, sketch, editor, selected, editable }: Look & { p: PropEntity; selected: boolean; editable: boolean }) {
  const onClick =
    editor && editable
      ? (e: ThreeEvent<MouseEvent>) => {
          e.stopPropagation();
          useStore.getState().select(p.id);
        }
      : undefined;
  const [w, h, d] = p.size;
  const tint = p.hero && !sketch ? '#8f9f8a' : undefined;
  return (
    <group ref={registerRef(p.id, editor)} position={p.position} rotation={[0, p.rotationY, 0]} onClick={onClick}>
      {p.kind === 'preset' && <PresetParts p={p} sketch={sketch} selected={selected} />}
      {p.kind === 'cylinder' && (
        <mesh castShadow receiveShadow>
          <cylinderGeometry args={[w / 2, w / 2, h, 14]} />
          <Surface sketch={sketch} selected={selected} color={tint} />
          <Edges threshold={25} color={edgeColor(sketch)} />
        </mesh>
      )}
      {(p.kind === 'box' || p.kind === 'wall') && (
        <mesh castShadow receiveShadow>
          <boxGeometry args={[w, h, d]} />
          <Surface sketch={sketch} selected={selected} color={tint} />
          <Edges threshold={15} color={edgeColor(sketch)} />
        </mesh>
      )}
      {p.kind === 'person' && (
        <>
          <mesh castShadow position={[0, -h / 2 + h * 0.4, 0]}>
            <cylinderGeometry args={[w * 0.34, w * 0.28, h * 0.8, 8]} />
            <Surface sketch={sketch} selected={selected} color={tint ?? (sketch ? undefined : '#b4b4b4')} />
            <Edges threshold={25} color={edgeColor(sketch)} />
          </mesh>
          <mesh castShadow position={[0, h / 2 - 0.12, 0]}>
            <icosahedronGeometry args={[0.12, 1]} />
            <Surface sketch={sketch} selected={selected} color={tint ?? (sketch ? undefined : '#b4b4b4')} />
            <Edges threshold={25} color={edgeColor(sketch)} />
          </mesh>
          <mesh position={[0, h / 2 - 0.12, 0.11]}>
            <boxGeometry args={[0.08, 0.03, 0.03]} />
            <meshBasicMaterial color={sketch ? '#2b2b2b' : '#555555'} />
          </mesh>
        </>
      )}
    </group>
  );
}

function RoomMesh({ r, sketch, editor, cutaway, selected }: Look & { r: Room; cutaway: boolean; selected: boolean }) {
  const [x, z, w, d] = r.rect;
  const t = 0.1;
  const inset = 0.05;
  const capH = (hh: number) => (cutaway ? Math.min(hh, 0.45) : hh);
  const walls: { key: string; h: number; pos: [number, number, number]; size: [number, number, number] }[] = [];
  const add = (key: string, rawH: number, pos: [number, number], size: [number, number]) => {
    if (rawH <= 0) return;
    const hh = capH(rawH);
    walls.push({ key, h: hh, pos: [pos[0], hh / 2, pos[1]], size: [size[0], hh, size[1]] });
  };
  add('n', r.walls.n, [x + w / 2, z + inset + t / 2], [w - 2 * inset, t]);
  add('s', r.walls.s, [x + w / 2, z + d - inset - t / 2], [w - 2 * inset, t]);
  add('w', r.walls.w, [x + inset + t / 2, z + d / 2], [t, d - 2 * inset]);
  add('e', r.walls.e, [x + w - inset - t / 2, z + d / 2], [t, d - 2 * inset]);

  const floorColor = sketch ? '#ebe7de' : selected ? '#6b5a3a' : r.isSet ? '#7a7a7a' : '#666666';
  const onClick = editor
    ? (e: ThreeEvent<MouseEvent>) => {
        e.stopPropagation();
        const s = useStore.getState();
        s.selectRoom(r.id);
        s.select(null);
      }
    : undefined;
  return (
    <group>
      <mesh position={[x + w / 2, -0.01, z + d / 2]} receiveShadow onClick={onClick}>
        <boxGeometry args={[w, 0.02, d]} />
        {sketch ? <meshToonMaterial color={floorColor} gradientMap={TOON_RAMP} /> : <meshStandardMaterial color={floorColor} roughness={1} />}
      </mesh>
      {walls.map((wl) => (
        <mesh key={wl.key} position={wl.pos} castShadow receiveShadow>
          <boxGeometry args={wl.size} />
          <Surface sketch={sketch} color={sketch ? '#f7f5f0' : '#b9b9b9'} />
          <Edges threshold={15} color={edgeColor(sketch)} />
        </mesh>
      ))}
    </group>
  );
}

function LightRig({ l, sketch, editor, selected }: Look & { l: LightEntity; selected: boolean }) {
  const spot = useRef<THREE.SpotLight>(null);
  const tgt = useMemo(() => new THREE.Object3D(), []);
  const color = kelvinToHex(l.kelvin);
  useEffect(() => {
    tgt.position.set(...l.target);
    tgt.updateMatrixWorld();
    if (spot.current) spot.current.target = tgt;
  }, [l.target, tgt]);
  const onClick = editor
    ? (e: ThreeEvent<MouseEvent>) => {
        e.stopPropagation();
        useStore.getState().select(l.id);
      }
    : undefined;
  const scale = sketch ? 0.1 : 1;
  return (
    <>
      {l.role === 'practical' ? (
        <pointLight position={l.position} color={color} intensity={l.intensity * 4 * scale} distance={7} decay={2} />
      ) : (
        <spotLight
          ref={spot}
          position={l.position}
          color={color}
          intensity={l.intensity * 45 * scale}
          angle={0.75}
          penumbra={0.9}
          distance={14}
          decay={2}
          castShadow={l.role === 'key' && !sketch}
          shadow-mapSize={[1024, 1024]}
          shadow-bias={-0.0004}
        />
      )}
      <primitive object={tgt} />
      {editor && (
        <>
          <group ref={registerRef(l.id, editor)} position={l.position} onClick={onClick}>
            <mesh>
              <icosahedronGeometry args={[selected ? 0.13 : 0.1, 0]} />
              <meshBasicMaterial color={selected ? SELECT : color} />
            </mesh>
          </group>
          <Line points={[l.position, l.target]} color={selected ? SELECT : color} lineWidth={1} dashed dashSize={0.12} gapSize={0.08} />
        </>
      )}
    </>
  );
}

function CameraGizmo({ c, selected, active }: { c: CameraEntity; selected: boolean; active: boolean }) {
  const group = useRef<THREE.Group>(null);
  const fov = vFovRad(c.focalMm, c.aspect);
  const ar = aspectRatio(c.aspect);
  const geom = useMemo(() => {
    const dist = 0.7;
    const hh = Math.tan(fov / 2) * dist;
    const hw = hh * ar;
    // Frustum along +Z (Object3D.lookAt points +Z at the target for non-camera objects).
    const v = [
      [0, 0, 0, -hw, hh, dist], [0, 0, 0, hw, hh, dist], [0, 0, 0, -hw, -hh, dist], [0, 0, 0, hw, -hh, dist],
      [-hw, hh, dist, hw, hh, dist], [hw, hh, dist, hw, -hh, dist], [hw, -hh, dist, -hw, -hh, dist], [-hw, -hh, dist, -hw, hh, dist],
      [-hw * 0.4, hh * 1.08, dist, 0, hh * 1.4, dist], [0, hh * 1.4, dist, hw * 0.4, hh * 1.08, dist],
    ].flat();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    return g;
  }, [fov, ar]);
  useEffect(() => () => geom.dispose(), [geom]);
  useLayoutEffect(() => {
    const g = group.current;
    if (!g) return;
    g.lookAt(new THREE.Vector3(...c.target));
    // The gizmo's +Z points at the target, so a clockwise operator roll is a positive rotateZ here.
    g.rotateZ(((c.rollDeg ?? 0) * Math.PI) / 180);
  });
  const color = selected ? SELECT : active ? '#ffd166' : '#e6e6e6';
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    useStore.getState().select(c.id);
  };
  const setRefs = (o: THREE.Group | null) => {
    group.current = o;
    registerRef(c.id, true)(o);
  };
  return (
    <>
      <group ref={setRefs} position={c.position} onClick={onClick}>
        <mesh position={[0, 0, -0.1]}>
          <boxGeometry args={[0.16, 0.13, 0.2]} />
          <meshBasicMaterial color={selected ? SELECT : '#3b3f45'} />
        </mesh>
        <mesh position={[0, 0, 0.03]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.045, 0.055, 0.07, 10]} />
          <meshBasicMaterial color="#202226" />
        </mesh>
        <lineSegments geometry={geom}>
          <lineBasicMaterial color={color} />
        </lineSegments>
      </group>
      <Line points={[c.position, c.target]} color={color} lineWidth={1} dashed dashSize={0.08} gapSize={0.08} transparent opacity={0.6} />
    </>
  );
}

export function SceneContent({ editor, sketch }: Look) {
  const scene = useStore((s) => s.scene);
  const selectedId = useStore((s) => s.selectedId);
  const selectedRoomId = useStore((s) => s.selectedRoomId);
  const cutaway = useStore((s) => editor && s.cutaway);
  const activeCamId = useStore((s) => s.scene.shots.find((x) => x.id === s.activeShotId)?.cameraId ?? null);
  // Only the editor view draws camera gizmos, so only it re-renders with the playhead.
  const playhead = useStore((s) => (editor ? s.playhead : 0));
  const follow = useStore((s) => s.follow);
  const tracks = useTracking((s) => (editor ? s.tracks : EMPTY_TRACKS));
  const playing = useStore((s) => editor && !!s.playing);
  const roomsLayer = layerState(scene, ROOMS_LAYER);
  return (
    <>
      <ambientLight intensity={sketch ? 0.6 : 0.32} />
      <hemisphereLight args={['#ffffff', '#3d3d3d', sketch ? 0.55 : 0.5]} />
      {sketch && <directionalLight position={[-4, 10, 6]} intensity={0.9} />}
      {!sketch && <directionalLight position={[6, 12, -6]} intensity={0.35} />}
      {roomsLayer.visible &&
        scene.rooms.map((r) => (
          <RoomMesh key={r.id} r={r} sketch={sketch} editor={editor && !roomsLayer.locked} cutaway={cutaway} selected={r.id === selectedRoomId} />
        ))}
      {scene.props
        .filter((p) => isVisible(scene, p))
        .map((p) => (
          <PropMesh key={p.id} p={p} sketch={sketch} editor={editor} editable={isEditable(scene, p)} selected={editor && p.id === selectedId} />
        ))}
      {scene.lights.map((l) => (
        <LightRig key={l.id} l={l} sketch={sketch} editor={editor && isVisible(scene, l)} selected={l.id === selectedId} />
      ))}
      {editor &&
        posedCameras(scene, playhead, playing || follow === 'shot', trackedPoses(tracks))
          .filter((c) => isVisible(scene, c))
          .map((c) => <CameraGizmo key={c.id} c={c} selected={c.id === selectedId} active={c.id === activeCamId} />)}
    </>
  );
}

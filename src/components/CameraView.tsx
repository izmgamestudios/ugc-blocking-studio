// src/components/CameraView.tsx
// Live "through the lens" preview of the active shot / selected camera, with move playback and frame capture.
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { PerspectiveCamera } from '@react-three/drei';
import { useStore } from '../store';
import { SceneContent } from './SceneContent';
import type { CameraEntity, Shot } from '../types';
import { aspectCss, aspectRatio, vFovDeg } from '../lib/lens';
import { evalMove } from '../lib/moves';
import { captureApi, captureFrame } from '../lib/capture';

function ViewCam({ cam, shot, scrub }: { cam: CameraEntity; shot?: Shot; scrub: React.RefObject<number> }) {
  const ref = useRef<THREE.PerspectiveCamera>(null);
  const size = useThree((s) => s.size);
  useFrame(() => {
    const c = ref.current;
    if (!c) return;
    const st = useStore.getState();
    let pose = { position: cam.position, target: cam.target };
    if (shot) {
      let t = scrub.current ?? 0;
      const pl = st.playing;
      if (pl && pl.shotId === shot.id) {
        t = (performance.now() - pl.start) / (Math.max(0.2, shot.duration) * 1000);
        if (t >= 1) {
          t = 1;
          st.stop();
        }
      }
      pose = evalMove(pose, shot.move, shot.amount, t);
    }
    c.position.set(...pose.position);
    c.lookAt(...pose.target);
    c.fov = vFovDeg(cam.focalMm, cam.aspect);
    c.aspect = size.width / Math.max(1, size.height);
    c.near = 0.03;
    c.far = 200;
    c.updateProjectionMatrix();
  });
  return <PerspectiveCamera ref={ref} makeDefault />;
}

function CaptureBridge() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    captureApi.fn = (pose, focal, aspect, width) => captureFrame(gl, scene, pose, focal, aspect, width);
    return () => {
      captureApi.fn = null;
    };
  }, [gl, scene]);
  return null;
}

export function CameraView() {
  const scene = useStore((s) => s.scene);
  const activeShotId = useStore((s) => s.activeShotId);
  const selectedId = useStore((s) => s.selectedId);
  const sketch = useStore((s) => s.viewSketch);
  const playing = useStore((s) => s.playing);
  const setViewSketch = useStore((s) => s.setViewSketch);
  const [guides, setGuides] = useState(true);
  const [scrubUi, setScrubUi] = useState(0);
  const scrub = useRef(0);

  const shot = scene.shots.find((s) => s.id === activeShotId);
  const cam =
    (shot && scene.cameras.find((c) => c.id === shot.cameraId)) ??
    scene.cameras.find((c) => c.id === selectedId) ??
    scene.cameras[0];

  useEffect(() => {
    scrub.current = 0;
    setScrubUi(0);
  }, [activeShotId]);

  if (!cam) {
    return (
      <div className="camview">
        <div className="empty">Kamera yok — araç çubuğundan “+ Kamera” ya da bir oda seçip “Oto A/B/C”.</div>
      </div>
    );
  }
  const portrait = aspectRatio(cam.aspect) < 1;
  const shotIndex = shot ? scene.shots.indexOf(shot) + 1 : null;

  return (
    <div className="camview">
      <div className="camview-head">
        <strong>{shotIndex ? `#${shotIndex} · ` : ''}{cam.name}</strong>
        <span className="muted">
          {cam.focalMm}mm · {cam.aspect}
          {shot ? ` · ${shot.size} · ${shot.move}` : ''}
        </span>
      </div>
      <div className="camview-frame" style={{ aspectRatio: aspectCss(cam.aspect), ...(portrait ? { height: '42vh' } : { width: '100%' }) }}>
        <Canvas shadows dpr={[1, 2]} gl={{ antialias: true }}>
          <color attach="background" args={[sketch ? '#f4f1ea' : '#3a3c40']} />
          <ViewCam cam={cam} shot={shot} scrub={scrub} />
          <SceneContent editor={false} sketch={sketch} />
          <CaptureBridge />
        </Canvas>
        {guides && (
          <div className="guides" aria-hidden="true">
            <div className="thirds" />
            {cam.aspect === '9:16' && (
              <>
                <div className="safe-top" />
                <div className="safe-bottom" />
                <div className="safe-right" />
              </>
            )}
          </div>
        )}
      </div>
      <div className="camview-controls">
        <div className="seg">
          <button type="button" className={!sketch ? 'on' : ''} onClick={() => setViewSketch(false)}>Gri</button>
          <button type="button" className={sketch ? 'on' : ''} onClick={() => setViewSketch(true)}>Eskiz</button>
        </div>
        <button type="button" className={guides ? 'on' : ''} onClick={() => setGuides((g) => !g)} title="1/3 kuralı + 9:16 UI güvenli alanları">
          Kılavuz
        </button>
        {shot && (
          <>
            <button
              type="button"
              onClick={() => (playing ? useStore.getState().stop() : useStore.getState().play(shot.id))}
              disabled={shot.move === 'static' && !playing}
            >
              {playing ? '■ Durdur' : '▶ Oynat'}
            </button>
            <input
              aria-label="Hareket zamanı"
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={scrubUi}
              onChange={(e) => {
                const v = Number(e.target.value);
                scrub.current = v;
                setScrubUi(v);
              }}
            />
          </>
        )}
      </div>
    </div>
  );
}

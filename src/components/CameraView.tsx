// src/components/CameraView.tsx
// Live "through the lens" preview of the shot at the playhead (or a raw camera) + PNG / MP4 export.
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { PerspectiveCamera } from '@react-three/drei';
import { useStore } from '../store';
import { useUi } from '../ui';
import { SceneContent } from './SceneContent';
import { aspectCss, aspectRatio, vFovDeg } from '../lib/lens';
import { captureApi, captureFrame } from '../lib/capture';
import { cameraRollRad } from '../lib/moves';
import { MediaOverlay } from '../media/MediaOverlay';
import { trackedPoses, useTracking } from '../motion/tracking';
import { currentView } from '../lib/view';
import { downloadBlob, slug } from '../lib/api';
import { hasKeys, shortTitle } from '../lib/shots';
import { GREYBOX, PAPER } from '../lib/theme';

function ViewCam() {
  const ref = useRef<THREE.PerspectiveCamera>(null);
  const size = useThree((s) => s.size);
  useFrame(() => {
    const c = ref.current;
    if (!c) return;
    const st = useStore.getState();
    const v = currentView(st.scene, st.activeShotId, st.selectedId, st.playhead, st.follow, trackedPoses(useTracking.getState().tracks));
    if (!v) return;
    c.position.set(...v.pose.position);
    c.lookAt(...v.pose.target);
    c.rotateZ(cameraRollRad(v.pose.rollDeg));
    c.fov = vFovDeg(v.pose.focalMm, v.cam.aspect);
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
    captureApi.fn = (pose, focal, aspect, width, ss) => captureFrame(gl, scene, pose, focal, aspect, width, ss);
    return () => {
      captureApi.fn = null;
    };
  }, [gl, scene]);
  return null;
}

/** Export width so the frame's short side is 1080 px (9:16 → 1080×1920, 16:9 → 1920×1080). */
export const exportWidth = (aspect: '9:16' | '16:9' | '1:1' | '4:5', shortSide = 1080): number =>
  aspectRatio(aspect) < 1 ? shortSide : Math.round(shortSide * aspectRatio(aspect));

export function CameraView() {
  const scene = useStore((s) => s.scene);
  const activeShotId = useStore((s) => s.activeShotId);
  const selectedId = useStore((s) => s.selectedId);
  const playhead = useStore((s) => s.playhead);
  const follow = useStore((s) => s.follow);
  const sketch = useStore((s) => s.viewSketch);
  const playing = useStore((s) => s.playing);
  const [guides, setGuides] = useState(true);
  const st = useStore.getState();
  // F12 (Render → Kare) asks for a PNG through the UI store; the latest exporter is kept in a ref.
  const pngRef = useRef<(() => void) | null>(null);
  const pngSignal = useUi((s) => s.pngSignal);
  useEffect(() => {
    if (!pngSignal) return;
    if (pngRef.current) pngRef.current();
    else useStore.getState().notify('PNG için önce bir kamera ekle.');
  }, [pngSignal]);

  const tracks = useTracking((s) => s.tracks);
  const v = currentView(scene, activeShotId, selectedId, playhead, follow, trackedPoses(tracks));
  pngRef.current = null;
  if (!v) {
    return (
      <div className="camview">
        <div className="empty">Kamera yok — <kbd>⇧A</kbd> → Kamera ya da bir oda seçip Nesne → Oto A/B/C.</div>
      </div>
    );
  }
  const { cam, shot } = v;
  const portrait = aspectRatio(cam.aspect) < 1;
  const shotIndex = shot ? scene.shots.indexOf(shot) + 1 : null;
  const activeShot = scene.shots.find((s) => s.id === activeShotId);

  const exportPng = () => {
    const fn = captureApi.fn;
    if (!fn) return;
    const w = exportWidth(cam.aspect);
    const canvas = fn({ position: v.pose.position, target: v.pose.target, rollDeg: v.pose.rollDeg }, v.pose.focalMm, cam.aspect, w, 1);
    const name = `${slug(scene.name)}-${slug(cam.name)}${shot ? `-shot${shotIndex}-${v.local.toFixed(1)}s` : ''}.png`;
    canvas.toBlob((b) => b && downloadBlob(b, name), 'image/png');
  };

  pngRef.current = exportPng;
  return (
    <div className="camview">
      <div className="camview-head">
        <div className="camview-title">
          <strong>
            {shotIndex ? `#${shotIndex} · ` : ''}
            {cam.name}
          </strong>
          {shot && (
            <span className="camview-shot" title={shot.title}>
              {shortTitle(shot.title)}
            </span>
          )}
        </div>
        <div className="camview-meta muted">
          <span>
            {Math.round(v.pose.focalMm)} mm
            {Math.round(v.pose.focalMm) !== Math.round(cam.focalMm) && <span title="Shot lensi kamera ayarından farklı (keyframe / teknik)"> (kamera {Math.round(cam.focalMm)})</span>}
            {' · '}
            {cam.aspect}
            {shot ? ` · ${shot.size} · ${hasKeys(shot) ? `${shot.keyframes?.length} keyframe` : shot.move}` : ' · canlı kamera'}
            {Math.round(v.pose.rollDeg) !== 0 && ` · roll ${Math.round(v.pose.rollDeg)}°`}
          </span>
          {shot && (
            <span className="camview-time">
              {v.local.toFixed(1)} / {shot.duration.toFixed(1)} sn
            </span>
          )}
        </div>
      </div>
      <div className="camview-frame" style={{ aspectRatio: aspectCss(cam.aspect), ...(portrait ? { height: '42vh' } : { width: '100%' }) }}>
        {/* preserveDrawingBuffer: the composite recorder copies this canvas every frame. */}
        <Canvas shadows dpr={[1, 2]} gl={{ antialias: true, preserveDrawingBuffer: true }}>
          <color attach="background" args={[sketch ? PAPER : GREYBOX.cameraBg]} />
          <ViewCam />
          <SceneContent editor={false} sketch={sketch} />
          <CaptureBridge />
        </Canvas>
        <MediaOverlay />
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
          <button type="button" className={!sketch ? 'on' : ''} onClick={() => st.setViewSketch(false)}>Gri</button>
          <button type="button" className={sketch ? 'on' : ''} onClick={() => st.setViewSketch(true)}>Eskiz</button>
        </div>
        <div className="seg" title="Shot: timeline'daki hareket/keyframe · Kamera: objenin şu anki konumu (keyframe düzenlerken)">
          <button type="button" className={follow === 'shot' ? 'on' : ''} onClick={() => st.setFollow('shot')}>Shot</button>
          <button type="button" className={follow === 'camera' ? 'on' : ''} onClick={() => st.setFollow('camera')}>Kamera</button>
        </div>
        <button type="button" className={guides ? 'on' : ''} onClick={() => setGuides(!guides)} title="1/3 kuralı + 9:16 UI güvenli alanları">
          Kılavuz
        </button>
      </div>
      <div className="camview-controls">
        {activeShot && (
          <button type="button" onClick={() => (playing ? st.stop() : st.play(activeShot.id))}>
            {playing ? '■ Durdur' : '▶ Shot'}
          </button>
        )}
        <div className="spacer" />
        <button type="button" onClick={exportPng} title="Bu kareyi PNG olarak indir (kısa kenar 1080 px)">
          PNG
        </button>
        <button type="button" className="primary" disabled={!scene.shots.length} onClick={() => st.setExportOpen(true)} title="Timeline'ı MP4 video olarak render et">
          MP4
        </button>
      </div>
    </div>
  );
}

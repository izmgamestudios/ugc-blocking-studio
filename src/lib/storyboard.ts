// src/lib/storyboard.ts
// Composes a printable storyboard sheet: header, top-down plan with numbered cameras, shot table, frames.
import type { CameraEntity, CameraMove, SceneDoc, Shot } from '../types';
import { kelvinToHex } from './kelvin';
import { hFovRad } from './lens';
import { moveUnit } from './moves';

const PAPER = '#f4f1ea';
const INK = '#2a2a28';
const MUTED = '#6b665d';
const ACCENT = '#c2410c';
const FONT = 'Inter, "Segoe UI", system-ui, sans-serif';

const COLS = 6;
const FW = 360;
const FH = 640;
const CAP = 170;
const GAP = 28;
const PAD = 56;

export interface StoryFrame {
  shot: Shot;
  camera: CameraEntity;
  image: HTMLCanvasElement;
}

function wrap(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, lh: number, maxLines: number) {
  const words = text.split(/\s+/).filter(Boolean);
  let line = '';
  let lines = 0;
  for (let i = 0; i < words.length; i++) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(test).width > maxW && line) {
      lines++;
      if (lines === maxLines) {
        ctx.fillText(`${line}…`, x, y);
        return;
      }
      ctx.fillText(line, x, y);
      y += lh;
      line = words[i];
    } else line = test;
  }
  if (line) ctx.fillText(line, x, y);
}

function arrow(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, head = 18) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - head * Math.cos(a - 0.45), y2 - head * Math.sin(a - 0.45));
  ctx.lineTo(x2 - head * Math.cos(a + 0.45), y2 - head * Math.sin(a + 0.45));
  ctx.closePath();
  ctx.fill();
}

/** Camera-move overlay drawn on a frame (classic storyboard arrows). */
function moveOverlay(ctx: CanvasRenderingContext2D, move: CameraMove, x: number, y: number, w: number, h: number) {
  if (move === 'static') return;
  ctx.save();
  const draw = () => {
    const cx = x + w / 2;
    const cy = y + h / 2;
    switch (move) {
      case 'dolly-in':
        for (const [sx, sy] of [[x + 24, y + 24], [x + w - 24, y + 24], [x + 24, y + h - 24], [x + w - 24, y + h - 24]])
          arrow(ctx, sx, sy, sx + (cx - sx) * 0.35, sy + (cy - sy) * 0.35);
        break;
      case 'dolly-out':
        for (const [ex, ey] of [[x + 24, y + 24], [x + w - 24, y + 24], [x + 24, y + h - 24], [x + w - 24, y + h - 24]])
          arrow(ctx, ex + (cx - ex) * 0.35, ey + (cy - ey) * 0.35, ex, ey);
        break;
      case 'truck-left':
        arrow(ctx, x + w * 0.8, y + h * 0.85, x + w * 0.2, y + h * 0.85);
        break;
      case 'truck-right':
        arrow(ctx, x + w * 0.2, y + h * 0.85, x + w * 0.8, y + h * 0.85);
        break;
      case 'pan-left':
      case 'pan-right': {
        const l = move === 'pan-left';
        ctx.beginPath();
        ctx.arc(cx, y + h * 0.32, w * 0.34, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
        const ang = l ? Math.PI * 1.15 : Math.PI * 1.85;
        const ex = cx + w * 0.34 * Math.cos(ang);
        const ey = y + h * 0.32 + w * 0.34 * Math.sin(ang);
        arrow(ctx, ex + (l ? 12 : -12), ey - 8, ex, ey);
        break;
      }
      case 'orbit-left':
      case 'orbit-right': {
        const l = move === 'orbit-left';
        ctx.beginPath();
        ctx.ellipse(cx, y + h * 0.78, w * 0.36, h * 0.06, 0, 0, Math.PI);
        ctx.stroke();
        const ex = l ? cx - w * 0.36 : cx + w * 0.36;
        arrow(ctx, ex + (l ? 6 : -6), y + h * 0.78 + 14, ex, y + h * 0.78);
        break;
      }
      case 'crane-up':
        arrow(ctx, x + w * 0.86, y + h * 0.75, x + w * 0.86, y + h * 0.25);
        break;
      case 'crane-down':
        arrow(ctx, x + w * 0.86, y + h * 0.25, x + w * 0.86, y + h * 0.75);
        break;
    }
  };
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.lineWidth = 10;
  draw();
  ctx.strokeStyle = ACCENT;
  ctx.fillStyle = ACCENT;
  ctx.lineWidth = 5;
  draw();
  ctx.restore();
}

function drawPlan(ctx: CanvasRenderingContext2D, doc: SceneDoc, frames: StoryFrame[], x: number, y: number, w: number, h: number) {
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#d8d2c6';
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, h);
  ctx.fillStyle = MUTED;
  ctx.font = `600 18px ${FONT}`;
  ctx.fillText('TOP-DOWN PLAN · KAMERA & IŞIK', x + 20, y + 32);

  let minX = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxZ = -Infinity;
  for (const r of doc.rooms) {
    minX = Math.min(minX, r.rect[0]);
    minZ = Math.min(minZ, r.rect[1]);
    maxX = Math.max(maxX, r.rect[0] + r.rect[2]);
    maxZ = Math.max(maxZ, r.rect[1] + r.rect[3]);
  }
  if (!Number.isFinite(minX)) {
    ctx.restore();
    return;
  }
  const top = 50;
  const s = Math.min((w - 40) / (maxX - minX), (h - top - 20) / (maxZ - minZ));
  const ox = x + (w - (maxX - minX) * s) / 2 - minX * s;
  const oy = y + top + (h - top - 20 - (maxZ - minZ) * s) / 2 - minZ * s;
  const P = (px: number, pz: number): [number, number] => [ox + px * s, oy + pz * s];

  for (const r of doc.rooms) {
    const [rx, ry] = P(r.rect[0], r.rect[1]);
    ctx.fillStyle = r.isSet ? '#ffffff' : '#ece8df';
    ctx.fillRect(rx, ry, r.rect[2] * s, r.rect[3] * s);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.strokeRect(rx, ry, r.rect[2] * s, r.rect[3] * s);
    ctx.fillStyle = MUTED;
    ctx.font = `600 15px ${FONT}`;
    ctx.fillText(`${r.code} · ${r.name}`, rx + 6, ry + 18);
  }
  for (const p of doc.props) {
    const [px, py] = P(p.position[0], p.position[2]);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-p.rotationY);
    ctx.fillStyle = p.hero ? '#9aa894' : '#cfc9bd';
    ctx.strokeStyle = '#8a857c';
    ctx.lineWidth = 1.5;
    if (p.kind === 'cylinder' || p.kind === 'person') {
      ctx.beginPath();
      ctx.ellipse(0, 0, (p.size[0] / 2) * s, (p.size[2] / 2) * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillRect((-p.size[0] / 2) * s, (-p.size[2] / 2) * s, p.size[0] * s, p.size[2] * s);
      ctx.strokeRect((-p.size[0] / 2) * s, (-p.size[2] / 2) * s, p.size[0] * s, p.size[2] * s);
    }
    ctx.restore();
  }
  for (const l of doc.lights) {
    const [lx, ly] = P(l.position[0], l.position[2]);
    ctx.fillStyle = kelvinToHex(l.kelvin);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(lx, ly, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.font = `700 10px ${FONT}`;
    ctx.fillText(l.role[0].toUpperCase(), lx - 3.5, ly + 3.5);
  }
  const byCam = new Map<string, number[]>();
  frames.forEach((f, i) => byCam.set(f.camera.id, [...(byCam.get(f.camera.id) ?? []), i + 1]));
  for (const f of frames) {
    const c = f.camera;
    if (byCam.get(c.id)?.[0] !== frames.indexOf(f) + 1) continue;
    const [cx, cy] = P(c.position[0], c.position[2]);
    const a = Math.atan2(c.target[2] - c.position[2], c.target[0] - c.position[0]);
    const half = hFovRad(c.focalMm, c.aspect) / 2;
    const L = Math.min(4, Math.max(1.2, Math.hypot(c.target[0] - c.position[0], c.target[2] - c.position[2]))) * s;
    ctx.fillStyle = 'rgba(194,65,12,0.16)';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + L * Math.cos(a - half), cy + L * Math.sin(a - half));
    ctx.lineTo(cx + L * Math.cos(a + half), cy + L * Math.sin(a + half));
    ctx.closePath();
    ctx.fill();
    const label = (byCam.get(c.id) ?? []).join(',');
    ctx.font = `700 14px ${FONT}`;
    const bw = Math.max(26, ctx.measureText(label).width + 14);
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.roundRect(cx - bw / 2, cy - 13, bw, 26, 13);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, cx - ctx.measureText(label).width / 2, cy + 5);
  }
  ctx.restore();
}

export function buildStoryboardSheet(doc: SceneDoc, frames: StoryFrame[]): HTMLCanvasElement {
  const rows = Math.max(1, Math.ceil(frames.length / COLS));
  const W = PAD * 2 + COLS * FW + (COLS - 1) * GAP;
  const HEADER = 150;
  const PLAN_H = 680;
  const H = PAD + HEADER + PLAN_H + 64 + rows * (FH + CAP + GAP) + PAD;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable');

  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);

  // Header
  const total = frames.reduce((n, f) => n + f.shot.duration, 0);
  ctx.fillStyle = INK;
  ctx.font = `700 60px ${FONT}`;
  ctx.fillText(`${doc.name} — Storyboard`, PAD, PAD + 60);
  ctx.fillStyle = MUTED;
  ctx.font = `500 24px ${FONT}`;
  ctx.fillText(
    `${frames.length} shot · toplam ${total.toFixed(1)} sn · house key ${doc.settings.houseKelvin}K / practical ${doc.settings.practicalKelvin}K · ${new Date().toLocaleDateString('tr-TR')}`,
    PAD,
    PAD + 104,
  );

  // Plan + shot table
  const planY = PAD + HEADER;
  const planW = 1460;
  drawPlan(ctx, doc, frames, PAD, planY, planW, PLAN_H);
  const tx = PAD + planW + 40;
  const tw = W - PAD - tx;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(tx, planY, tw, PLAN_H);
  ctx.strokeStyle = '#d8d2c6';
  ctx.lineWidth = 2;
  ctx.strokeRect(tx, planY, tw, PLAN_H);
  ctx.fillStyle = MUTED;
  ctx.font = `600 18px ${FONT}`;
  ctx.fillText('SHOT LIST', tx + 20, planY + 32);
  ctx.font = `500 17px ${FONT}`;
  const maxRows = Math.floor((PLAN_H - 70) / 30);
  frames.slice(0, maxRows).forEach((f, i) => {
    const yy = planY + 70 + i * 30;
    ctx.fillStyle = INK;
    ctx.fillText(`${i + 1}`, tx + 20, yy);
    ctx.fillText(f.camera.name, tx + 60, yy);
    ctx.fillStyle = MUTED;
    const mv = f.shot.keyframes?.length
      ? `${f.shot.keyframes.length} keyframe`
      : f.shot.move === 'static'
        ? 'static'
        : `${f.shot.move} ${f.shot.amount}${moveUnit(f.shot.move)}`;
    ctx.fillText(`${f.camera.focalMm}mm · ${f.shot.size} · ${mv} · ${f.shot.duration}s`, tx + 170, yy);
  });
  if (frames.length > maxRows) ctx.fillText(`+${frames.length - maxRows} shot daha…`, tx + 20, planY + PLAN_H - 20);

  // Frames
  const gy = planY + PLAN_H + 64;
  frames.forEach((f, i) => {
    const col = i % COLS;
    const row = Math.floor(i / COLS);
    const fx = PAD + col * (FW + GAP);
    const fy = gy + row * (FH + CAP + GAP);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(fx, fy, FW, FH);
    const ir = f.image.width / f.image.height;
    let dw = FW;
    let dh = FW / ir;
    if (dh > FH) {
      dh = FH;
      dw = FH * ir;
    }
    const dx = fx + (FW - dw) / 2;
    const dy = fy + (FH - dh) / 2;
    ctx.drawImage(f.image, dx, dy, dw, dh);
    if (!f.shot.keyframes?.length) moveOverlay(ctx, f.shot.move, dx, dy, dw, dh);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.strokeRect(fx, fy, FW, FH);
    ctx.fillStyle = INK;
    ctx.fillRect(fx, fy, 52, 40);
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 24px ${FONT}`;
    ctx.fillText(String(i + 1), fx + 14, fy + 29);

    const cy = fy + FH + 30;
    ctx.fillStyle = INK;
    ctx.font = `700 17px ${FONT}`;
    const mv = f.shot.keyframes?.length ? `${f.shot.keyframes.length} KEYFRAME` : f.shot.move === 'static' ? 'STATIC' : f.shot.move.toUpperCase();
    ctx.fillText(`${f.camera.focalMm}mm | ${f.shot.duration}s | ${mv} | ${f.shot.size}`, fx, cy);
    ctx.font = `600 18px ${FONT}`;
    wrap(ctx, f.shot.title, fx, cy + 28, FW, 22, 2);
    ctx.fillStyle = MUTED;
    ctx.font = `400 16px ${FONT}`;
    wrap(ctx, f.shot.notes || `${f.camera.name}`, fx, cy + 76, FW, 20, 3);
  });
  return cv;
}

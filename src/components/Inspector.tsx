// src/components/Inspector.tsx
import { useState } from 'react';
import type { CameraAngle, Room } from '../../data/types';
import { activeRooms, diagonalFovDeg, findAngle, findRoom, horizontalFov916Deg, house } from '../lib/house';
import type { Selection } from './FloorPlan';

interface InspectorProps {
  selection: Selection;
  onSelect: (selection: Selection) => void;
}

export function Inspector({ selection, onSelect }: InspectorProps) {
  if (!selection) return <Overview onSelect={onSelect} />;

  if (selection.kind === 'room') {
    const room = findRoom(selection.code);
    return room ? <RoomDetail room={room} onSelect={onSelect} /> : null;
  }

  const hit = findAngle(selection.id);
  return hit ? <AngleDetail room={hit.room} angle={hit.angle} onSelect={onSelect} /> : null;
}

function Overview({ onSelect }: { onSelect: (s: Selection) => void }) {
  const ls = house.lightStandard;
  return (
    <div className="inspector-body">
      <p className="eyebrow">Sprint 1 · MVP setleri</p>
      <h2>3 hero set</h2>
      <p className="muted">Bir sete ya da kamera işaretine tıkla. Diğer 6 set sonraki sprintlerde açılacak.</p>
      <ul className="room-list">
        {activeRooms().map((r) => (
          <li key={r.code}>
            <button type="button" className="room-chip" onClick={() => onSelect({ kind: 'room', code: r.code })}>
              <span className="code">{r.code}</span>
              <span>{r.name}</span>
              <span className="muted">{r.areaM2} m²</span>
            </button>
          </li>
        ))}
      </ul>
      <h3>House Light Standard</h3>
      <dl className="facts">
        <dt>Key / fill</dt>
        <dd>{ls.kelvin.key}K</dd>
        <dt>Practical</dt>
        <dd>{ls.kelvin.practical}K</dd>
        <dt>Kamera</dt>
        <dd>
          WB {ls.camera.whiteBalanceK}K · {ls.camera.aspect} · {ls.camera.resolution}/{ls.camera.fps} fps · {ls.camera.shutter}
        </dd>
      </dl>
    </div>
  );
}

function RoomDetail({ room, onSelect }: { room: Room; onSelect: (s: Selection) => void }) {
  return (
    <div className="inspector-body">
      <button type="button" className="back" onClick={() => onSelect(null)}>
        ← Genel bakış
      </button>
      <p className="eyebrow">
        {room.code} · {room.areaM2} m² · {room.nameEn}
      </p>
      <h2>{room.name}</h2>
      <div className="tags">
        {room.useCases.map((u) => (
          <span key={u} className="tag">
            {u}
          </span>
        ))}
      </div>

      <h3>Kamera açıları</h3>
      <ul className="angle-list">
        {room.angles.map((a) => (
          <li key={a.id}>
            <button type="button" className="angle-row" onClick={() => onSelect({ kind: 'angle', id: a.id })}>
              <span className={`badge mark-${a.letter}`}>{a.letter}</span>
              <span>{a.description}</span>
              <span className="muted">{a.lensMm35Equiv} mm</span>
            </button>
          </li>
        ))}
      </ul>

      <h3>Hero objeler</h3>
      <ul className="plain">
        {room.heroObjects.map((o) => (
          <li key={o}>{o}</li>
        ))}
      </ul>

      <h3>Işık</h3>
      <dl className="facts">
        <dt>Key</dt>
        <dd>{room.light.key}</dd>
        <dt>Fill</dt>
        <dd>{room.light.fill ?? '—'}</dd>
        <dt>Practical</dt>
        <dd>{room.light.practical ?? '—'}</dd>
      </dl>
      {room.notes?.map((n) => (
        <p key={n} className="note">
          {n}
        </p>
      ))}

      <PromptBlock prompt={room.aiPrompt} />
    </div>
  );
}

function AngleDetail({ room, angle, onSelect }: { room: Room; angle: CameraAngle; onSelect: (s: Selection) => void }) {
  return (
    <div className="inspector-body">
      <button type="button" className="back" onClick={() => onSelect({ kind: 'room', code: room.code })}>
        ← {room.name}
      </button>
      <p className="eyebrow">Kamera işareti</p>
      <h2>{angle.id}</h2>
      <p>{angle.description}</p>
      <dl className="facts">
        <dt>Çekim</dt>
        <dd>{angle.shot}</dd>
        <dt>Lens (35 mm eşd.)</dt>
        <dd>{angle.lensMm35Equiv} mm</dd>
        <dt>Yatay FOV (9:16)</dt>
        <dd>{horizontalFov916Deg(angle.lensMm35Equiv).toFixed(1)}°</dd>
        <dt>Diyagonal FOV</dt>
        <dd>{diagonalFovDeg(angle.lensMm35Equiv).toFixed(1)}°</dd>
        <dt>Yükseklik</dt>
        <dd>{angle.overhead ? 'Overhead / top-down' : angle.heightCm ? `${angle.heightCm} cm` : 'Belirtilmedi'}</dd>
        <dt>Zemin işareti</dt>
        <dd>
          x {angle.floorMark.x.toFixed(2)} m · y {angle.floorMark.y.toFixed(2)} m
        </dd>
      </dl>
      <p className="note">Kamera yönü şimdilik oda merkezine bakacak şekilde varsayıldı; gerçek ölçüler S0'da girilecek.</p>
    </div>
  );
}

function PromptBlock({ prompt }: { prompt: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="prompt">
      <div className="prompt-head">
        <h3>AI Set Prompt</h3>
        <button type="button" className="copy" onClick={copy} aria-live="polite">
          {copied ? 'Kopyalandı' : 'Kopyala'}
        </button>
      </div>
      <p>{prompt}</p>
    </div>
  );
}

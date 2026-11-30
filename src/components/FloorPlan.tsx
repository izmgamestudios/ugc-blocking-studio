// src/components/FloorPlan.tsx
import type { KeyboardEvent } from 'react';
import type { CameraAngle, Room, SetCode } from '../../data/types';
import {
  defaultHeadingRad,
  fovWedgePath,
  horizontalFov916Deg,
  house,
  isActiveRoom,
  rectCenter,
} from '../lib/house';

export type Selection = { kind: 'room'; code: SetCode } | { kind: 'angle'; id: CameraAngle['id'] } | null;

interface FloorPlanProps {
  selection: Selection;
  onSelect: (selection: Selection) => void;
}

const WEDGE_LENGTH_M = 2.2;
const PAD_M = 0.3;

function activateOnKey(e: KeyboardEvent, fn: () => void) {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    fn();
  }
}

export function FloorPlan({ selection, onSelect }: FloorPlanProps) {
  const { w, h } = house.house.bounds;
  const selectedRoomCode =
    selection?.kind === 'room' ? selection.code : selection?.kind === 'angle' ? (selection.id.split('-')[0] as SetCode) : null;

  return (
    <svg
      className="plan"
      viewBox={`${-PAD_M} ${-PAD_M} ${w + PAD_M * 2} ${h + PAD_M * 2}`}
      role="group"
      aria-label="UGC House kat planı, S1 setleri ve kamera işaretleri"
    >
      <rect x={0} y={0} width={w} height={h} className="plan-house" />

      {house.house.utilityZones.map((z) => (
        <g key={z.code} aria-hidden="true">
          <rect x={z.rect.x} y={z.rect.y} width={z.rect.w} height={z.rect.h} className="plan-utility" />
          <text x={z.rect.x + 0.2} y={z.rect.y + 0.45} className="plan-label plan-label-muted">
            {z.rect.w < 2.5 ? z.code : z.name}
          </text>
          <title>{z.name}</title>
        </g>
      ))}

      {house.rooms.map((room) => (
        <RoomShape
          key={room.code}
          room={room}
          active={isActiveRoom(room)}
          selected={selectedRoomCode === room.code}
          onSelect={() => onSelect({ kind: 'room', code: room.code })}
        />
      ))}

      {house.rooms.filter((r) => isActiveRoom(r)).flatMap((room) =>
        room.angles.map((angle) => (
          <AngleMark
            key={angle.id}
            room={room}
            angle={angle}
            selected={selection?.kind === 'angle' && selection.id === angle.id}
            onSelect={() => onSelect({ kind: 'angle', id: angle.id })}
          />
        )),
      )}
    </svg>
  );
}

interface RoomShapeProps {
  room: Room;
  active: boolean;
  selected: boolean;
  onSelect: () => void;
}

function RoomShape({ room, active, selected, onSelect }: RoomShapeProps) {
  const { x, y, w, h } = room.rect;
  const c = rectCenter(room.rect);
  const className = ['plan-room', active ? 'is-active' : 'is-ghost', selected ? 'is-selected' : ''].join(' ');

  if (!active) {
    return (
      <g className={className} aria-hidden="true">
        <rect x={x} y={y} width={w} height={h} />
        <text x={c.x} y={c.y} textAnchor="middle" className="plan-label plan-label-muted">
          {room.name} · {room.mvpSprint}
        </text>
      </g>
    );
  }

  return (
    <g
      className={className}
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      aria-label={`${room.name} seti, ${room.areaM2} metrekare`}
      onClick={onSelect}
      onKeyDown={(e) => activateOnKey(e, onSelect)}
    >
      <rect x={x} y={y} width={w} height={h} />
      {/* Bottom-right keeps labels clear of the camera marks in the S1 rooms. */}
      <text x={x + w - 0.25} y={y + h - 0.6} textAnchor="end" className="plan-label">
        {room.code} · {room.name}
      </text>
      <text x={x + w - 0.25} y={y + h - 0.22} textAnchor="end" className="plan-label plan-label-muted">
        {room.areaM2} m²
      </text>
    </g>
  );
}

interface AngleMarkProps {
  room: Room;
  angle: CameraAngle;
  selected: boolean;
  onSelect: () => void;
}

function AngleMark({ room, angle, selected, onSelect }: AngleMarkProps) {
  const { x, y } = angle.floorMark;
  const heading = defaultHeadingRad(room, angle);
  const fov = horizontalFov916Deg(angle.lensMm35Equiv);

  return (
    <g
      className={['plan-mark', `mark-${angle.letter}`, selected ? 'is-selected' : ''].join(' ')}
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      aria-label={`Kamera ${angle.id}: ${angle.description}, ${angle.lensMm35Equiv} milimetre`}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
      onKeyDown={(e) => activateOnKey(e, onSelect)}
    >
      {angle.overhead ? (
        <circle cx={x} cy={y} r={0.7} className="plan-wedge" />
      ) : (
        <path d={fovWedgePath(angle.floorMark, heading, fov, WEDGE_LENGTH_M)} className="plan-wedge" />
      )}
      <circle cx={x} cy={y} r={0.26} className="plan-mark-dot" />
      <text x={x} y={y + 0.1} textAnchor="middle" className="plan-mark-label">
        {angle.letter}
      </text>
    </g>
  );
}

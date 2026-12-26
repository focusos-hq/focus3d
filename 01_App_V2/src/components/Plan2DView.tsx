import { useRef, useState } from 'react';
import type { FloorSpec, SceneObject } from '../types/scene';

interface Plan2DViewProps {
  floor: FloorSpec;
  objects: SceneObject[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onMoveObject: (id: string, x: number, z: number) => void;
}

const PX_PER_METER = 64;
const PADDING_PX = 56;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function Plan2DView({
  floor,
  objects,
  selectedId,
  onSelect,
  onMoveObject,
}: Plan2DViewProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [dragState, setDragState] = useState<{
    id: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origZ: number;
  } | null>(null);

  const floorW = Math.max(1, floor.width) * PX_PER_METER;
  const floorD = Math.max(1, floor.depth) * PX_PER_METER;
  const svgW = floorW + PADDING_PX * 2;
  const svgH = floorD + PADDING_PX * 2;
  const originX = svgW / 2;
  const originY = svgH / 2;

  const xLines: number[] = [];
  for (let m = -Math.floor(floor.width / 2); m <= Math.floor(floor.width / 2); m++) {
    xLines.push(m);
  }
  const zLines: number[] = [];
  for (let m = -Math.floor(floor.depth / 2); m <= Math.floor(floor.depth / 2); m++) {
    zLines.push(m);
  }

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragState) return;
    const dxMeters = (e.clientX - dragState.startClientX) / PX_PER_METER;
    const dzMeters = (e.clientY - dragState.startClientY) / PX_PER_METER;
    onMoveObject(
      dragState.id,
      round2(dragState.origX + dxMeters),
      round2(dragState.origZ + dzMeters),
    );
  };

  const handlePointerUp = () => {
    setDragState(null);
  };

  return (
    <div className="plan2d-container">
      <div className="plan2d-badge">
        Top-Down 2D Plan · {floor.width}m × {floor.depth}m (1m grid · Drag objects to move X/Z)
      </div>

      <svg
        ref={svgRef}
        className="plan2d-svg"
        viewBox={`0 0 ${svgW} ${svgH}`}
        onPointerDown={(e) => {
          if (e.target === svgRef.current) {
            onSelect(null);
          }
        }}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
      >
        {/* Floor slab */}
        <rect
          x={originX - floorW / 2}
          y={originY - floorD / 2}
          width={floorW}
          height={floorD}
          fill="#ffffff"
          stroke="#64748b"
          strokeWidth={2}
        />

        {/* 1m Grid lines */}
        {xLines.map((m) => (
          <line
            key={`gx-${m}`}
            x1={originX + m * PX_PER_METER}
            y1={originY - floorD / 2}
            x2={originX + m * PX_PER_METER}
            y2={originY + floorD / 2}
            stroke={m === 0 ? '#cbd5e1' : '#e2e8f0'}
            strokeWidth={m === 0 ? 1.5 : 1}
          />
        ))}
        {zLines.map((m) => (
          <line
            key={`gz-${m}`}
            x1={originX - floorW / 2}
            y1={originY + m * PX_PER_METER}
            x2={originX + floorW / 2}
            y2={originY + m * PX_PER_METER}
            stroke={m === 0 ? '#cbd5e1' : '#e2e8f0'}
            strokeWidth={m === 0 ? 1.5 : 1}
          />
        ))}

        {/* Floor dimensions */}
        <text
          x={originX}
          y={originY - floorD / 2 - 14}
          textAnchor="middle"
          fontSize={12}
          fontWeight={600}
          fill="#334155"
        >
          {floor.width} m
        </text>
        <text
          x={originX - floorW / 2 - 16}
          y={originY}
          textAnchor="middle"
          fontSize={12}
          fontWeight={600}
          fill="#334155"
          transform={`rotate(-90 ${originX - floorW / 2 - 16} ${originY})`}
        >
          {floor.depth} m
        </text>

        {/* Scene objects */}
        {objects.map((obj) => {
          const cx = originX + obj.position.x * PX_PER_METER;
          const cy = originY + obj.position.z * PX_PER_METER;
          const wPx = Math.max(10, Math.abs(obj.scale.x) * PX_PER_METER);
          const rawDepth = obj.kind === 'plane' ? Math.max(0.08, obj.scale.z * 0.06) : obj.scale.z;
          const dPx = Math.max(8, Math.abs(rawDepth) * PX_PER_METER);
          const isSelected = obj.id === selectedId;
          const rotDeg = -obj.rotation.y;

          return (
            <g
              key={obj.id}
              transform={`translate(${cx}, ${cy}) rotate(${rotDeg})`}
              style={{ cursor: 'grab' }}
              onPointerDown={(e) => {
                e.stopPropagation();
                onSelect(obj.id);
                setDragState({
                  id: obj.id,
                  startClientX: e.clientX,
                  startClientY: e.clientY,
                  origX: obj.position.x,
                  origZ: obj.position.z,
                });
              }}
            >
              {obj.kind === 'cylinder' ? (
                <ellipse
                  rx={wPx / 2}
                  ry={dPx / 2}
                  fill={obj.color}
                  fillOpacity={0.78}
                  stroke={isSelected ? '#2563eb' : '#334155'}
                  strokeWidth={isSelected ? 2.5 : 1.2}
                />
              ) : (
                <rect
                  x={-wPx / 2}
                  y={-dPx / 2}
                  width={wPx}
                  height={dPx}
                  rx={2}
                  fill={obj.color}
                  fillOpacity={0.78}
                  stroke={isSelected ? '#2563eb' : '#334155'}
                  strokeWidth={isSelected ? 2.5 : 1.2}
                />
              )}
              <text
                x={0}
                y={4}
                textAnchor="middle"
                fontSize={10}
                fontWeight={600}
                fill="#0f172a"
                pointerEvents="none"
              >
                {obj.name}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

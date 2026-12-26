import { useMemo, useRef, useState } from 'react';
import { Grid, Printer, Ruler } from 'lucide-react';
import { computeNonOverlappingLabels } from '../plan/planLayout';
import type { FloorSpec, SceneObject } from '../types/scene';

interface Plan2DViewProps {
  floor: FloorSpec;
  objects: SceneObject[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onMoveObject: (id: string, x: number, z: number) => void;
}

const PADDING_PX = 76;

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
  const [showGrid, setShowGrid] = useState(true);
  const [showDimensions, setShowDimensions] = useState(true);
  const [printSafe, setPrintSafe] = useState(false);

  const [dragState, setDragState] = useState<{
    id: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origZ: number;
  } | null>(null);

  const maxDim = Math.max(floor.width, floor.depth, 6);
  const pxPerMeter = maxDim > 10 ? 48 : 64;
  const floorW = Math.max(1, floor.width) * pxPerMeter;
  const floorD = Math.max(1, floor.depth) * pxPerMeter;
  const svgW = floorW + PADDING_PX * 2;
  const svgH = floorD + PADDING_PX * 2;
  const originX = svgW / 2;
  const originY = svgH / 2;

  const xLines = useMemo(() => {
    const arr: number[] = [];
    for (let m = -Math.floor(floor.width / 2); m <= Math.floor(floor.width / 2); m++) {
      arr.push(m);
    }
    return arr;
  }, [floor.width]);

  const zLines = useMemo(() => {
    const arr: number[] = [];
    for (let m = -Math.floor(floor.depth / 2); m <= Math.floor(floor.depth / 2); m++) {
      arr.push(m);
    }
    return arr;
  }, [floor.depth]);

  const placedLabels = useMemo(
    () => computeNonOverlappingLabels(objects, originX, originY, pxPerMeter),
    [objects, originX, originY, pxPerMeter],
  );

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragState) return;
    const dxMeters = (e.clientX - dragState.startClientX) / pxPerMeter;
    const dzMeters = (e.clientY - dragState.startClientY) / pxPerMeter;
    onMoveObject(
      dragState.id,
      round2(dragState.origX + dxMeters),
      round2(dragState.origZ + dzMeters),
    );
  };

  const handlePointerUp = () => {
    setDragState(null);
  };

  const leftEdge = originX - floorW / 2;
  const rightEdge = originX + floorW / 2;
  const topEdge = originY - floorD / 2;
  const bottomEdge = originY + floorD / 2;

  return (
    <div className={`plan2d-container ${printSafe ? 'is-print-safe' : ''}`}>
      <div className="gizmo-toolbar" role="toolbar" aria-label="2D Plan Tools">
        <button
          type="button"
          className={`gizmo-btn ${showGrid ? 'is-active' : ''}`}
          onClick={() => setShowGrid((g) => !g)}
        >
          <Grid size={14} />
          <span>Grid 1m</span>
        </button>
        <button
          type="button"
          className={`gizmo-btn ${showDimensions ? 'is-active' : ''}`}
          onClick={() => setShowDimensions((d) => !d)}
        >
          <Ruler size={14} />
          <span>Dimensions</span>
        </button>
        <button
          type="button"
          className={`gizmo-btn ${printSafe ? 'is-active' : ''}`}
          onClick={() => setPrintSafe((p) => !p)}
        >
          <Printer size={14} />
          <span>Print-Safe</span>
        </button>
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
          x={leftEdge}
          y={topEdge}
          width={floorW}
          height={floorD}
          fill="#ffffff"
          stroke={printSafe ? '#0f172a' : '#64748b'}
          strokeWidth={2}
        />

        {/* 1m Grid lines */}
        {showGrid &&
          xLines.map((m) => (
            <line
              key={`gx-${m}`}
              x1={originX + m * pxPerMeter}
              y1={topEdge}
              x2={originX + m * pxPerMeter}
              y2={bottomEdge}
              stroke={m === 0 ? '#cbd5e1' : '#e2e8f0'}
              strokeWidth={m === 0 ? 1.4 : 1}
            />
          ))}
        {showGrid &&
          zLines.map((m) => (
            <line
              key={`gz-${m}`}
              x1={leftEdge}
              y1={originY + m * pxPerMeter}
              x2={rightEdge}
              y2={originY + m * pxPerMeter}
              stroke={m === 0 ? '#cbd5e1' : '#e2e8f0'}
              strokeWidth={m === 0 ? 1.4 : 1}
            />
          ))}

        {/* Architectural dimension lines */}
        {showDimensions && (
          <g fill="#0f172a" stroke="#475569" strokeWidth={1}>
            {/* Top width line */}
            <line x1={leftEdge} y1={topEdge - 24} x2={rightEdge} y2={topEdge - 24} />
            <line x1={leftEdge} y1={topEdge - 30} x2={leftEdge} y2={topEdge - 18} />
            <line x1={rightEdge} y1={topEdge - 30} x2={rightEdge} y2={topEdge - 18} />
            <text
              x={originX}
              y={topEdge - 31}
              textAnchor="middle"
              fontSize={12}
              fontWeight={600}
              stroke="none"
            >
              {floor.width.toFixed(2)} m
            </text>

            {/* Left depth line */}
            <line x1={leftEdge - 24} y1={topEdge} x2={leftEdge - 24} y2={bottomEdge} />
            <line x1={leftEdge - 30} y1={topEdge} x2={leftEdge - 18} y2={topEdge} />
            <line x1={leftEdge - 30} y1={bottomEdge} x2={leftEdge - 18} y2={bottomEdge} />
            <text
              x={leftEdge - 34}
              y={originY}
              textAnchor="middle"
              fontSize={12}
              fontWeight={600}
              stroke="none"
              transform={`rotate(-90 ${leftEdge - 34} ${originY})`}
            >
              {floor.depth.toFixed(2)} m
            </text>

            {/* Front indicator & 1m scale bar */}
            <text
              x={originX}
              y={bottomEdge + 22}
              textAnchor="middle"
              fontSize={11}
              fontWeight={600}
              fill="#64748b"
              stroke="none"
            >
              ▲ FRONT / ENTRANCE
            </text>

            <line x1={rightEdge - pxPerMeter} y1={bottomEdge + 22} x2={rightEdge} y2={bottomEdge + 22} strokeWidth={2} />
            <text
              x={rightEdge - pxPerMeter / 2}
              y={bottomEdge + 36}
              textAnchor="middle"
              fontSize={10}
              stroke="none"
              fill="#475569"
            >
              Scale: 1.0 m
            </text>
          </g>
        )}

        {/* Scene objects */}
        {objects.map((obj) => {
          if (obj.visible === false) return null;
          const cx = originX + obj.position.x * pxPerMeter;
          const cy = originY + obj.position.z * pxPerMeter;
          const wPx = Math.max(10, Math.abs(obj.scale.x) * pxPerMeter);
          const rawDepth = obj.kind === 'plane' ? Math.max(0.08, obj.scale.z * 0.06) : obj.scale.z;
          const dPx = Math.max(8, Math.abs(rawDepth) * pxPerMeter);
          const isSelected = obj.id === selectedId;
          const rotDeg = -obj.rotation.y;

          return (
            <g
              key={obj.id}
              transform={`translate(${cx}, ${cy}) rotate(${rotDeg})`}
              style={{ cursor: obj.locked ? 'not-allowed' : 'grab' }}
              onPointerDown={(e) => {
                e.stopPropagation();
                onSelect(obj.id);
                if (obj.locked) return;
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
                  fill={printSafe ? 'none' : obj.color}
                  fillOpacity={printSafe ? 0 : 0.72}
                  stroke={isSelected ? '#2563eb' : '#0f172a'}
                  strokeWidth={isSelected ? 2.5 : 1.2}
                />
              ) : (
                <rect
                  x={-wPx / 2}
                  y={-dPx / 2}
                  width={wPx}
                  height={dPx}
                  rx={2}
                  fill={printSafe ? 'none' : obj.color}
                  fillOpacity={printSafe ? 0 : 0.72}
                  stroke={isSelected ? '#2563eb' : '#0f172a'}
                  strokeWidth={isSelected ? 2.5 : 1.2}
                />
              )}
            </g>
          );
        })}

        {/* Non-overlapping print-safe labels */}
        {placedLabels.map((lbl) => (
          <g key={`lbl-${lbl.objectId}`} pointerEvents="none">
            {lbl.hasLeader && (
              <line
                x1={lbl.anchorX}
                y1={lbl.anchorY}
                x2={lbl.x}
                y2={lbl.y}
                stroke="#64748b"
                strokeWidth={0.9}
                strokeDasharray="2 2"
              />
            )}
            <rect
              x={lbl.x - 46}
              y={lbl.y - 12}
              width={92}
              height={24}
              rx={4}
              fill="rgba(255,255,255,0.92)"
              stroke="#cbd5e1"
              strokeWidth={0.8}
            />
            <text x={lbl.x} y={lbl.y - 1} textAnchor="middle" fontSize={9.5} fontWeight={600} fill="#0f172a">
              {lbl.title.length > 15 ? `${lbl.title.slice(0, 14)}…` : lbl.title}
            </text>
            {showDimensions && (
              <text x={lbl.x} y={lbl.y + 9} textAnchor="middle" fontSize={8.5} fill="#475569">
                {lbl.dimText}
              </text>
            )}
          </g>
        ))}
      </svg>
    </div>
  );
}

import { AlertTriangle, Package } from 'lucide-react';
import { deriveProductionParts } from './partsHelper';
import type { SceneGroup, SceneObject } from '../types/scene';

interface PartsPanelProps {
  objects: SceneObject[];
  groups?: SceneGroup[];
  selectedIds: string[];
  onSelect: (id: string) => void;
  onAutoAssignPartIds: () => void;
}

export function PartsPanel({
  objects,
  groups,
  selectedIds,
  onSelect,
  onAutoAssignPartIds,
}: PartsPanelProps) {
  const rows = deriveProductionParts(objects, groups);
  const incompleteCount = rows.filter((r) => r.isIncomplete).length;

  return (
    <div className="parts-panel">
      <div className="panel-header-row" style={{ marginBottom: 8 }}>
        <div className="panel-title" style={{ marginBottom: 0 }}>
          Assembly &gt; Parts ({rows.length})
        </div>
        <button
          type="button"
          className="mini-action-btn"
          onClick={onAutoAssignPartIds}
          title="กำหนด Part ID อัตโนมัติให้ชิ้นที่ยังไม่มี"
        >
          Auto ID
        </button>
      </div>

      {incompleteCount > 0 && (
        <div className="parts-warning">
          <AlertTriangle size={13} />
          <span>ข้อมูลผลิตยังไม่ครบ {incompleteCount} ชิ้น (ขาด Part ID หรือ Material)</span>
        </div>
      )}

      <ul className="parts-list">
        {rows.map((row) => {
          const isSelected = selectedIds.includes(row.objectId);
          return (
            <li key={row.objectId}>
              <button
                type="button"
                className={`part-card ${isSelected ? 'is-selected' : ''}`}
                onClick={() => onSelect(row.objectId)}
              >
                <div className="part-card-top">
                  <span className="part-id-tag">
                    <Package size={11} />
                    <span>{row.partId}</span>
                  </span>
                  {row.isIncomplete && (
                    <span className="part-warn-dot" title="ข้อมูลผลิตไม่ครบ">
                      !
                    </span>
                  )}
                </div>
                <div className="part-card-name">{row.name}</div>
                <div className="part-card-meta">
                  <span>{row.sizeLabel}</span>
                  <span>
                    ×{row.qty} · {row.material}
                  </span>
                </div>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

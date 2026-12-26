import type { SceneGroup, SceneObject } from '../types/scene';

export interface ProductionPartRow {
  objectId: string;
  partId: string;
  name: string;
  groupName: string;
  sizeLabel: string;
  qty: number;
  material: string;
  notes: string;
  isIncomplete: boolean;
}

function formatSizeMeters(obj: SceneObject): string {
  const w = Math.round(obj.scale.x * 100) / 100;
  const h = Math.round(obj.scale.y * 100) / 100;
  const d = obj.kind === 'plane' ? 0.06 : Math.round(obj.scale.z * 100) / 100;
  return `${w} × ${h} × ${d} m`;
}

export function isPartSpecIncomplete(obj: SceneObject): boolean {
  const hasPartId = Boolean(obj.partId && obj.partId.trim().length > 0);
  const hasMaterial = Boolean(obj.material && obj.material.trim().length > 0);
  const qtyOk = (obj.qty ?? 1) > 0;
  return !hasPartId || !hasMaterial || !qtyOk;
}

export function deriveProductionParts(
  objects: SceneObject[],
  groups: SceneGroup[] = [],
): ProductionPartRow[] {
  const groupMap = new Map(groups.map((g) => [g.id, g.name]));
  return objects.map((obj) => ({
    objectId: obj.id,
    partId: obj.partId?.trim() || '—',
    name: obj.name,
    groupName: obj.groupId ? groupMap.get(obj.groupId) ?? 'Assembly' : 'Ungrouped',
    sizeLabel: formatSizeMeters(obj),
    qty: obj.qty ?? 1,
    material: obj.material?.trim() || '—',
    notes: obj.productionNotes?.trim() || '',
    isIncomplete: isPartSpecIncomplete(obj),
  }));
}

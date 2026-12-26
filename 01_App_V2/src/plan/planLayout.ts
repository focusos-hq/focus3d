import type { SceneObject } from '../types/scene';

export interface PlacedPlanLabel {
  objectId: string;
  x: number;
  y: number;
  anchorX: number;
  anchorY: number;
  title: string;
  dimText: string;
  hasLeader: boolean;
}

interface Box2D {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

function overlaps(a: Box2D, b: Box2D): boolean {
  return !(a.x2 < b.x1 || a.x1 > b.x2 || a.y2 < b.y1 || a.y1 > b.y2);
}

export function computeNonOverlappingLabels(
  objects: SceneObject[],
  originX: number,
  originY: number,
  pxPerMeter: number,
): PlacedPlanLabel[] {
  const placedBoxes: Box2D[] = [];
  const results: PlacedPlanLabel[] = [];

  for (const obj of objects) {
    if (obj.visible === false) continue;

    const anchorX = originX + obj.position.x * pxPerMeter;
    const anchorY = originY + obj.position.z * pxPerMeter;
    const w = Math.round(obj.scale.x * 100) / 100;
    const d = obj.kind === 'plane' ? 0.06 : Math.round(obj.scale.z * 100) / 100;
    const dimText = `${w}×${d}m`;
    const title = obj.partId ? `${obj.partId} · ${obj.name}` : obj.name;

    const labelW = Math.max(78, Math.min(140, title.length * 6.2 + 12));
    const labelH = 26;

    const offsets = [0, -28, 28, -56, 56, -84, 84];
    let chosenY = anchorY;
    for (const dy of offsets) {
      const candidate: Box2D = {
        x1: anchorX - labelW / 2,
        y1: anchorY + dy - labelH / 2,
        x2: anchorX + labelW / 2,
        y2: anchorY + dy + labelH / 2,
      };
      if (!placedBoxes.some((b) => overlaps(candidate, b))) {
        chosenY = anchorY + dy;
        placedBoxes.push(candidate);
        break;
      }
      if (dy === offsets[offsets.length - 1]) {
        chosenY = anchorY + dy;
        placedBoxes.push(candidate);
      }
    }

    results.push({
      objectId: obj.id,
      x: anchorX,
      y: chosenY,
      anchorX,
      anchorY,
      title,
      dimText,
      hasLeader: Math.abs(chosenY - anchorY) > 8,
    });
  }

  return results;
}

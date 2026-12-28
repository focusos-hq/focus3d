import type { SceneObject } from '../types/scene';

export type ArtworkSlotName = 'body' | 'lid';

export function getSlotDimensionsMm(
  obj: SceneObject,
  slot: ArtworkSlotName,
  heightRatio = 0.72,
  coverageDeg = 360,
): { widthMm: number; heightMm: number; diameterMm: number; label: string } {
  const round1 = (v: number) => Math.round(v * 10) / 10;
  const diameterMm = round1(obj.scale.x * 1000);
  const clampedDeg = Math.min(360, Math.max(1, coverageDeg));

  if (slot === 'lid') {
    return {
      widthMm: diameterMm,
      heightMm: diameterMm,
      diameterMm,
      label: `Ø ${diameterMm} mm`,
    };
  }

  if (obj.kind === 'cylinder') {
    const circumferenceMm = Math.PI * obj.scale.x * 1000;
    const arcWidthMm = round1(circumferenceMm * (clampedDeg / 360));
    const heightMm = round1(obj.scale.y * heightRatio * 1000);
    return {
      widthMm: arcWidthMm,
      heightMm,
      diameterMm,
      label: `Ø${diameterMm} (${Math.round(clampedDeg)}°) · ${arcWidthMm} × ${heightMm} mm`,
    };
  }

  const widthMm = round1(obj.scale.x * 0.96 * 1000);
  const heightMm = round1(obj.scale.y * heightRatio * 1000);
  return {
    widthMm,
    heightMm,
    diameterMm,
    label: `${widthMm} × ${heightMm} mm`,
  };
}

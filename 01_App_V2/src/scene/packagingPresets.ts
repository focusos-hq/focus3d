import type { SceneObject } from '../types/scene';

export type PackagingPresetKind = 'box' | 'bottle' | 'jar' | 'lid' | 'hc8010';

export function createPackagingObjects(
  preset: PackagingPresetKind,
  index: number,
): SceneObject[] {
  const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  switch (preset) {
    case 'box':
      return [
        {
          id: `pkg-box-${uid()}`,
          partId: `PKG-BOX-${String(index).padStart(2, '0')}`,
          name: `Packaging Box ${index}`,
          kind: 'box',
          position: { x: 0, y: 0.05, z: 0 },
          rotation: { x: 0, y: 0, z: 0 },
          scale: { x: 0.08, y: 0.1, z: 0.08 },
          color: '#f8fafc',
          material: 'Art Card 350gsm',
          finish: 'matte',
          qty: 1,
        },
      ];
    case 'bottle':
      return [
        {
          id: `pkg-bottle-${uid()}`,
          partId: `PKG-BTL-${String(index).padStart(2, '0')}`,
          name: `Bottle ${index} (Ø65×160mm)`,
          kind: 'cylinder',
          position: { x: 0, y: 0.08, z: 0 },
          rotation: { x: 0, y: 0, z: 0 },
          scale: { x: 0.065, y: 0.16, z: 0.065 },
          color: '#bae6fd',
          material: 'Clear PET',
          finish: 'clear',
          qty: 1,
        },
      ];
    case 'jar':
      return [
        {
          id: `pkg-jar-${uid()}`,
          partId: `PKG-JAR-${String(index).padStart(2, '0')}`,
          name: `Jar Body ${index} (Ø80×100mm)`,
          kind: 'cylinder',
          position: { x: 0, y: 0.05, z: 0 },
          rotation: { x: 0, y: 0, z: 0 },
          scale: { x: 0.08, y: 0.1, z: 0.08 },
          color: '#e0f2fe',
          material: 'Clear PET',
          finish: 'clear',
          qty: 1,
        },
      ];
    case 'lid':
      return [
        {
          id: `pkg-lid-${uid()}`,
          partId: `PKG-LID-${String(index).padStart(2, '0')}`,
          name: `Lid ${index} (Ø82×15mm)`,
          kind: 'cylinder',
          position: { x: 0, y: 0.106, z: 0 },
          rotation: { x: 0, y: 0, z: 0 },
          scale: { x: 0.082, y: 0.015, z: 0.082 },
          color: '#ffffff',
          material: 'PP White',
          finish: 'glossy',
          qty: 1,
        },
      ];
    case 'hc8010':
      return [
        {
          id: `pkg-hc8010-body-${uid()}`,
          partId: 'PKG-HC8010-BODY',
          name: 'HC8010 Jar (Ø80×100mm)',
          kind: 'cylinder',
          position: { x: 0, y: 0.05, z: 0 },
          rotation: { x: 0, y: 0, z: 0 },
          scale: { x: 0.08, y: 0.1, z: 0.08 },
          color: '#e0f2fe',
          material: 'Clear PET',
          finish: 'clear',
          qty: 1,
        },
        {
          id: `pkg-hc8010-lid-${uid()}`,
          partId: 'PKG-HC8010-LID',
          name: 'HC8010 Lid (Ø82×15mm)',
          kind: 'cylinder',
          position: { x: 0, y: 0.106, z: 0 },
          rotation: { x: 0, y: 0, z: 0 },
          scale: { x: 0.082, y: 0.015, z: 0.082 },
          color: '#ffffff',
          material: 'PP White',
          finish: 'glossy',
          qty: 1,
        },
      ];
  }
}

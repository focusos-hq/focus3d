import type { SceneState } from '../types/scene';

export const SAMPLE_BOOTH_FIXTURE: SceneState = {
  version: 2,
  projectId: '00000000-0000-4000-8000-000000000001',
  revision: 1,
  unit: 'meter',
  axes: 'y-up-right-handed',
  projectName: 'New Booth Project',
  floor: {
    width: 6,
    depth: 4,
    color: '#1e222b',
  },
  objects: [
    {
      id: 'backdrop-1',
      partId: 'PART-BD-01',
      name: 'Main Backdrop',
      kind: 'plane',
      position: { x: 0, y: 1.4, z: -1.6 },
      rotation: { x: 0, y: 0, z: 0 },
      scale: { x: 4, y: 2.8, z: 1 },
      color: '#3b82f6',
    },
    {
      id: 'counter-1',
      partId: 'PART-CT-01',
      name: 'Reception Counter',
      kind: 'box',
      position: { x: 0, y: 0.45, z: 0.7 },
      rotation: { x: 0, y: 0, z: 0 },
      scale: { x: 1.6, y: 0.9, z: 0.6 },
      color: '#e2e8f0',
    },
  ],
  assets: [],
  updatedAt: '2026-12-26T00:00:00.000Z',
};

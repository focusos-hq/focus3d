import type { SceneObject } from '../types/scene';

export type PackagingPresetKind = 'box' | 'bottle' | 'jar' | 'lid' | 'hc8010' | 'hc8010-filled';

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
    case 'hc8010-filled': {
      const groupId = `grp-hc8010-${uid()}`;
      return [
        {
          id: `pkg-hc8010-body-${uid()}`,
          groupId,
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
          groupId,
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
        {
          id: `pkg-hc8010-contents-${uid()}`,
          groupId,
          partId: 'PKG-HC8010-CONTENTS',
          name: 'Cookie Contents (400ml)',
          kind: 'cylinder',
          position: { x: 0, y: 0.05, z: 0 },
          rotation: { x: 0, y: 0, z: 0 },
          scale: { x: 0.08, y: 0.1, z: 0.08 },
          color: '#d59b52',
          material: 'Baked Mini Cookies',
          finish: 'matte',
          contents: {
            fillLevel: 'filled',
            flavor: 'golden',
          },
          qty: 1,
        },
      ];
    }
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

import type { LightingPresetKind, LightingStudioSpec } from '../types/scene';

export type PackagingPropKind = 'pedestal' | 'bubble' | 'ribbon' | 'backdrop';
export type PackagingScenePresetKind =
  | 'floating-product'
  | 'clean-skincare'
  | 'ribbon-spotlight';

export function createPackagingProp(
  prop: PackagingPropKind,
  index: number,
): SceneObject {
  const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  switch (prop) {
    case 'pedestal':
      return {
        id: `prop-pedestal-${uid()}`,
        partId: `PROP-PED-${String(index).padStart(2, '0')}`,
        name: `Pedestal ${index} (Ø95×22mm)`,
        kind: 'cylinder',
        position: { x: 0, y: 0.011, z: 0 },
        rotation: { x: 0, y: 0, z: 0 },
        scale: { x: 0.095, y: 0.022, z: 0.095 },
        color: '#f8fafc',
        material: 'Matte Plaster',
        finish: 'matte',
        qty: 1,
      };
    case 'bubble':
      return {
        id: `prop-bubble-${uid()}`,
        partId: `PROP-BBL-${String(index).padStart(2, '0')}`,
        name: `Glass Bubble ${index} (Ø26mm)`,
        kind: 'sphere',
        position: { x: 0.075, y: 0.085, z: 0.02 },
        rotation: { x: 0, y: 0, z: 0 },
        scale: { x: 0.026, y: 0.026, z: 0.026 },
        color: '#dbeafe',
        material: 'Clear Glass',
        finish: 'clear',
        qty: 1,
      };
    case 'ribbon':
      return {
        id: `prop-ribbon-${uid()}`,
        partId: `PROP-RBN-${String(index).padStart(2, '0')}`,
        name: `Curved Ribbon ${index}`,
        kind: 'torus',
        position: { x: 0, y: 0.055, z: 0 },
        rotation: { x: 68, y: 20, z: -18 },
        scale: { x: 0.13, y: 0.13, z: 0.04 },
        color: '#c4b5fd',
        material: 'Satin Acrylic',
        finish: 'glossy',
        qty: 1,
      };
    case 'backdrop':
      return {
        id: `prop-backdrop-${uid()}`,
        partId: `PROP-BKG-${String(index).padStart(2, '0')}`,
        name: `Studio Backdrop ${index}`,
        kind: 'plane',
        position: { x: 0, y: 0.14, z: -0.14 },
        rotation: { x: 0, y: 0, z: 0 },
        scale: { x: 0.42, y: 0.28, z: 0.01 },
        color: '#eef2ff',
        material: 'Matte Seamless Paper',
        finish: 'matte',
        qty: 1,
      };
  }
}

export function createPackagingScenePreset(
  preset: PackagingScenePresetKind,
  baseIndex: number,
): SceneObject[] {
  const mk = (prop: PackagingPropKind, offset: number) =>
    createPackagingProp(prop, baseIndex + offset);

  switch (preset) {
    case 'floating-product': {
      const b1 = mk('bubble', 1);
      b1.position = { x: -0.075, y: 0.095, z: 0.03 };
      b1.scale = { x: 0.028, y: 0.028, z: 0.028 };
      const b2 = mk('bubble', 2);
      b2.position = { x: 0.08, y: 0.045, z: 0.04 };
      b2.scale = { x: 0.02, y: 0.02, z: 0.02 };
      const b3 = mk('bubble', 3);
      b3.position = { x: 0.055, y: 0.13, z: -0.03 };
      b3.scale = { x: 0.018, y: 0.018, z: 0.018 };
      return [b1, b2, b3];
    }
    case 'clean-skincare': {
      const p1 = mk('pedestal', 1);
      p1.position = { x: -0.085, y: 0.012, z: -0.02 };
      p1.scale = { x: 0.085, y: 0.024, z: 0.085 };
      p1.color = '#f1f5f9';
      const bg = mk('backdrop', 2);
      bg.color = '#f8fafc';
      return [p1, bg];
    }
    case 'ribbon-spotlight': {
      const r1 = mk('ribbon', 1);
      const b1 = mk('bubble', 2);
      b1.position = { x: -0.07, y: 0.09, z: 0.035 };
      b1.scale = { x: 0.022, y: 0.022, z: 0.022 };
      const bg = mk('backdrop', 3);
      bg.color = '#ede9fe';
      return [r1, b1, bg];
    }
  }
}

export const LIGHTING_PRESETS: Record<
  LightingPresetKind,
  { label: string; spec: LightingStudioSpec }
> = {
  'soft-product': {
    label: 'Soft Product (แสงนุ่ม)',
    spec: {
      preset: 'soft-product',
      ambientIntensity: 0.72,
      shadowIntensity: 0.14,
      shadowSoftness: 4,
      key: { enabled: true, color: '#ffffff', intensity: 1.15, angleDeg: 38, elevation: 1.1 },
      fill: { enabled: true, color: '#f1f5f9', intensity: 0.5, angleDeg: -120, elevation: 0.7 },
      rim: { enabled: true, color: '#e0e7ff', intensity: 0.45, angleDeg: -145, elevation: 0.85 },
    },
  },
  'bright-clean': {
    label: 'Bright Clean (พื้นขาว)',
    spec: {
      preset: 'bright-clean',
      ambientIntensity: 0.95,
      shadowIntensity: 0.08,
      shadowSoftness: 5,
      key: { enabled: true, color: '#ffffff', intensity: 1.35, angleDeg: 25, elevation: 1.25 },
      fill: { enabled: true, color: '#ffffff', intensity: 0.7, angleDeg: -95, elevation: 0.8 },
      rim: { enabled: true, color: '#ffffff', intensity: 0.35, angleDeg: 165, elevation: 0.9 },
    },
  },
  'warm-premium': {
    label: 'Warm Premium (อบอุ่น)',
    spec: {
      preset: 'warm-premium',
      ambientIntensity: 0.65,
      shadowIntensity: 0.2,
      shadowSoftness: 3.5,
      key: { enabled: true, color: '#fff0db', intensity: 1.25, angleDeg: 48, elevation: 1.05 },
      fill: { enabled: true, color: '#fde68a', intensity: 0.35, angleDeg: -115, elevation: 0.6 },
      rim: { enabled: true, color: '#fed7aa', intensity: 0.55, angleDeg: -140, elevation: 0.8 },
    },
  },
  'rim-light': {
    label: 'Rim Light (เน้นขอบ)',
    spec: {
      preset: 'rim-light',
      ambientIntensity: 0.45,
      shadowIntensity: 0.26,
      shadowSoftness: 2.5,
      key: { enabled: true, color: '#f8fafc', intensity: 1.0, angleDeg: 55, elevation: 1.0 },
      fill: { enabled: true, color: '#cbd5e1', intensity: 0.3, angleDeg: -85, elevation: 0.55 },
      rim: { enabled: true, color: '#c7d2fe', intensity: 1.15, angleDeg: -155, elevation: 0.95 },
    },
  },
};

import type { AtmosphereMood } from '../types/scene';

export const ATMOSPHERE_MOODS: Record<
  AtmosphereMood,
  {
    label: string;
    swatch: string;
    bgTop: string;
    bgBottom: string;
    lightingPreset: LightingPresetKind;
  }
> = {
  'clean-white': {
    label: 'Clean White',
    swatch: '#f8fafc',
    bgTop: '#ffffff',
    bgBottom: '#eef2f7',
    lightingPreset: 'bright-clean',
  },
  'warm-cafe': {
    label: 'Warm Café',
    swatch: '#f5e6d3',
    bgTop: '#fdf6ec',
    bgBottom: '#ebd6be',
    lightingPreset: 'warm-premium',
  },
  'natural-daylight': {
    label: 'Natural Daylight',
    swatch: '#e0f2fe',
    bgTop: '#f0f9ff',
    bgBottom: '#e2e8f0',
    lightingPreset: 'soft-product',
  },
  'pastel-campaign': {
    label: 'Pastel Campaign',
    swatch: '#ede9fe',
    bgTop: '#f5f3ff',
    bgBottom: '#fce7f3',
    lightingPreset: 'soft-product',
  },
  'dark-premium': {
    label: 'Dark Premium',
    swatch: '#1e293b',
    bgTop: '#1e293b',
    bgBottom: '#0f172a',
    lightingPreset: 'rim-light',
  },
};

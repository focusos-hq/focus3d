export type SceneUnit = 'meter';
export type CoordinateSystem = 'y-up-right-handed';
export type WorkspaceKind = 'booth' | 'packaging';
export type MaterialFinish = 'matte' | 'glossy' | 'clear';
export type ArtworkFitMode = 'fit' | 'fill';
export type ArtworkBackMode = 'white' | 'solid' | 'clear' | 'image';
export type CookieFillLevel = 'filled' | 'half' | 'empty';
export type CookieFlavorKind = 'golden' | 'cocoa' | 'red-velvet' | 'custom' | 'mixed';

export interface CookieContentsSpec {
  fillLevel: CookieFillLevel;
  flavor: CookieFlavorKind;
  customColor?: string;
}

export const COOKIE_FLAVOR_COLORS: Record<
  Exclude<CookieFlavorKind, 'custom' | 'mixed'>,
  { label: string; hex: string }
> = {
  golden: { label: 'Original / Golden', hex: '#d59b52' },
  cocoa: { label: 'Cocoa / Dark Brown', hex: '#5b3824' },
  'red-velvet': { label: 'Red Velvet', hex: '#8c2d2d' },
};
export type PrimitiveKind = 'box' | 'cylinder' | 'plane' | 'sphere' | 'torus' | 'model';
export type AspectRatioPreset = 'free' | '1:1' | '4:5' | '16:9';
export type LightingPresetKind = 'soft-product' | 'bright-clean' | 'warm-premium' | 'rim-light';
export type AtmosphereMood =
  | 'clean-white'
  | 'warm-cafe'
  | 'natural-daylight'
  | 'pastel-campaign'
  | 'dark-premium';
export type BackdropMode = 'mood' | 'solid' | 'gradient' | 'image' | 'transparent';

export interface SceneBackgroundSpec {
  mood: AtmosphereMood;
  backdropMode: BackdropMode;
  solidColor?: string;
  gradientTop?: string;
  gradientBottom?: string;
  imageAssetRef?: string;
  imageFit?: 'fit' | 'fill';
  showFloor?: boolean;
  showShadow?: boolean;
}

export interface SavedCameraView {
  id: string;
  name: string;
  pos: [number, number, number];
  target: [number, number, number];
  fov?: number;
  isOrtho?: boolean;
}

export interface LightConfig {
  enabled: boolean;
  color: string;
  intensity: number;
  angleDeg: number;
  elevation: number;
}

export interface LightingStudioSpec {
  preset: LightingPresetKind;
  ambientIntensity: number;
  shadowIntensity: number;
  shadowSoftness: number;
  key: LightConfig;
  fill: LightConfig;
  rim: LightConfig;
}

export interface ArtworkSlotSpec {
  assetRef: string;
  heightRatio?: number;
  coverageDeg?: number;
  offsetX?: number;
  offsetY?: number;
  scaleX?: number;
  scaleY?: number;
  lockAspect?: boolean;
  rotationDeg?: number;
  seamDeg?: number;
  fitMode?: ArtworkFitMode;
  aspectRatio?: number;
  opacity?: number;
  backMode?: ArtworkBackMode;
  backColor?: string;
  backOpacity?: number;
  backAssetRef?: string;
  backOffsetX?: number;
  backOffsetY?: number;
  backScaleX?: number;
  backScaleY?: number;
  backRotationDeg?: number;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface FloorSpec {
  width: number;
  depth: number;
  color: string;
}

export interface AssetRef {
  assetId: string;
  name: string;
  mimeType: string;
  sizeBytes?: number;
  hashSha256?: string;
  driveFileId?: string;
}

export interface SceneGroup {
  id: string;
  name: string;
}

export interface SceneObject {
  id: string;
  partId?: string;
  groupId?: string;
  name: string;
  kind: PrimitiveKind;
  position: Vec3;
  rotation: Vec3;
  scale: Vec3;
  color: string;
  assetRef?: string;
  visible?: boolean;
  locked?: boolean;
  material?: string;
  finish?: MaterialFinish;
  artworks?: {
    body?: ArtworkSlotSpec;
    lid?: ArtworkSlotSpec;
  };
  contents?: CookieContentsSpec;
  qty?: number;
  productionNotes?: string;
}

export interface SceneState {
  version: number;
  projectId: string;
  revision: number;
  workspace?: WorkspaceKind;
  unit: SceneUnit;
  axes: CoordinateSystem;
  projectName: string;
  floor: FloorSpec;
  objects: SceneObject[];
  groups?: SceneGroup[];
  assets: AssetRef[];
  cameraViews?: SavedCameraView[];
  cameraFov?: number;
  aspectRatio?: AspectRatioPreset;
  lighting?: LightingStudioSpec;
  background?: SceneBackgroundSpec;
  updatedAt: string;
}

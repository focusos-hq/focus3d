export type SceneUnit = 'meter';
export type CoordinateSystem = 'y-up-right-handed';
export type WorkspaceKind = 'booth' | 'packaging';
export type MaterialFinish = 'matte' | 'glossy' | 'clear';
export type ArtworkFitMode = 'fit' | 'fill';
export type PrimitiveKind = 'box' | 'cylinder' | 'plane' | 'model';

export interface ArtworkSlotSpec {
  assetRef: string;
  heightRatio?: number;
  offsetX?: number;
  offsetY?: number;
  rotationDeg?: number;
  seamDeg?: number;
  fitMode?: ArtworkFitMode;
  aspectRatio?: number;
  opacity?: number;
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
  updatedAt: string;
}

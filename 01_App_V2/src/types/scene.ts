export type SceneUnit = 'meter';
export type CoordinateSystem = 'y-up-right-handed';
export type PrimitiveKind = 'box' | 'cylinder' | 'plane' | 'model';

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
  qty?: number;
  productionNotes?: string;
}

export interface SceneState {
  version: number;
  projectId: string;
  revision: number;
  unit: SceneUnit;
  axes: CoordinateSystem;
  projectName: string;
  floor: FloorSpec;
  objects: SceneObject[];
  groups?: SceneGroup[];
  assets: AssetRef[];
  updatedAt: string;
}

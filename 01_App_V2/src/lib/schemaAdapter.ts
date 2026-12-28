import type { AssetRef, PrimitiveKind, SceneObject, SceneState, Vec3 } from '../types/scene';

type Vec3Input = Partial<Vec3> | [number, number, number] | number[];

interface LegacyObject {
  id?: string | number;
  partId?: string;
  name?: string;
  type?: string;
  kind?: string;
  position?: Vec3Input;
  localPosition?: Vec3Input;
  rotation?: Vec3Input | number;
  quaternion?: [number, number, number, number] | number[];
  scale?: Vec3Input;
  size?: Vec3Input;
  localScale?: Vec3Input;
  color?: string;
  assetId?: string;
  assetRef?: string;
}

interface LegacyAsset extends Partial<AssetRef> {
  id?: string;
  assetId?: string;
  name?: string;
  kind?: string;
  mimeType?: string;
  data?: string;
}

interface LegacyScene {
  version?: number;
  groups?: SceneState['groups'];
  projectId?: string;
  revision?: number;
  workspace?: string;
  projectName?: string;
  unit?: string;
  axes?: string;
  floor?: Partial<{ width: number; depth: number; color: string }>;
  objects?: LegacyObject[];
  assets?: LegacyAsset[];
  updatedAt?: string;
}

function toVec3(input: Vec3Input | undefined, fallback: Vec3): Vec3 {
  if (!input) return { ...fallback };
  if (Array.isArray(input)) {
    return {
      x: Number(input[0] ?? fallback.x),
      y: Number(input[1] ?? fallback.y),
      z: Number(input[2] ?? fallback.z),
    };
  }
  return {
    x: Number(input.x ?? fallback.x),
    y: Number(input.y ?? fallback.y),
    z: Number(input.z ?? fallback.z),
  };
}

function toRotationDeg(item: LegacyObject): Vec3 {
  if (Array.isArray(item.quaternion) && item.quaternion.length === 4) {
    const x = Number(item.quaternion[0] ?? 0);
    const y = Number(item.quaternion[1] ?? 0);
    const z = Number(item.quaternion[2] ?? 0);
    const w = Number(item.quaternion[3] ?? 1);
    const m11 = 1 - 2 * (y * y + z * z);
    const m12 = 2 * (x * y - z * w);
    const m13 = 2 * (x * z + y * w);
    const m22 = 1 - 2 * (x * x + z * z);
    const m23 = 2 * (y * z - x * w);
    const m32 = 2 * (y * z + x * w);
    const m33 = 1 - 2 * (x * x + y * y);
    const ey = Math.asin(Math.min(1, Math.max(-1, m13)));
    let ex = 0;
    let ez = 0;
    if (Math.abs(m13) < 0.9999999) {
      ex = Math.atan2(-m23, m33);
      ez = Math.atan2(-m12, m11);
    } else {
      ex = Math.atan2(m32, m22);
      ez = 0;
    }
    const rad2deg = 180 / Math.PI;
    return {
      x: Math.round(ex * rad2deg * 100) / 100,
      y: Math.round(ey * rad2deg * 100) / 100,
      z: Math.round(ez * rad2deg * 100) / 100,
    };
  }
  if (typeof item.rotation === 'number') {
    return {
      x: 0,
      y: Math.round(((item.rotation * 180) / Math.PI) * 100) / 100,
      z: 0,
    };
  }
  return toVec3(item.rotation, { x: 0, y: 0, z: 0 });
}

function normalizeKind(raw?: string): PrimitiveKind {
  if (raw === 'model') return 'model';
  if (raw === 'cylinder' || raw === 'pillar') return 'cylinder';
  if (raw === 'plane' || raw === 'panel' || raw === 'backdrop') return 'plane';
  if (raw === 'sphere') return 'sphere';
  if (raw === 'torus') return 'torus';
  return 'box';
}

function adaptAssets(rawAssets?: LegacyAsset[]): AssetRef[] {
  if (!Array.isArray(rawAssets)) return [];
  return rawAssets.map((a, idx) => ({
    sizeBytes:a.sizeBytes, hashSha256:a.hashSha256, driveFileId:a.driveFileId,
    assetId: String(a.assetId ?? a.id ?? `asset-${idx + 1}`),
    name: String(a.name ?? `Asset ${idx + 1}`),
    mimeType:
      a.mimeType ??
      (a.kind === 'glb' ? 'model/gltf-binary' : 'application/octet-stream'),
    ...(typeof a.data === 'string' ? {sizeBytes:a.data.length} : {}),
  }));
}

function productionFields({
  groupId,
  visible,
  locked,
  material,
  finish,
  artworks,
  contents,
  qty,
  productionNotes,
}: SceneObject) {
  return {
    groupId,
    visible,
    locked,
    material,
    finish,
    artworks,
    contents,
    qty,
    productionNotes,
  };
}

export function adaptLegacySceneToV2(input: LegacyScene): SceneState {
  if (!input || typeof input !== 'object' || !Array.isArray(input.objects)) {
    throw new Error('Invalid scene JSON: missing objects array');
  }

  const objects: SceneObject[] = input.objects.map((item, idx) => ({
    id: String(item.id ?? `obj-${idx + 1}`),
    ...(input.version === 2 ? productionFields(item as SceneObject) : {}),
    partId: item.partId,
    name: item.name ?? `Object ${idx + 1}`,
    kind: normalizeKind(item.kind ?? item.type),
    position: toVec3(item.position ?? item.localPosition, { x: 0, y: 0, z: 0 }),
    rotation: toRotationDeg(item),
    scale: toVec3(item.scale ?? item.size ?? item.localScale, { x: 1, y: 1, z: 1 }),
    color: typeof item.color === 'string' ? item.color : '#60a5fa',
    assetRef: item.assetRef ?? item.assetId,
  }));

  const rawW = Number(input.floor?.width ?? 6);
  const rawD = Number(input.floor?.depth ?? 4);

  return {
    version: 2,
    projectId: input.projectId ?? crypto.randomUUID(),
    revision: Number(input.revision ?? 1),
    workspace: input.workspace === 'packaging' ? 'packaging' : 'booth',
    unit: 'meter',
    axes: 'y-up-right-handed',
    projectName: input.projectName ?? 'Imported Booth Project',
    floor: {
      width: Number.isFinite(rawW) && rawW > 0 ? rawW : 6,
      depth: Number.isFinite(rawD) && rawD > 0 ? rawD : 4,
      color: typeof input.floor?.color === 'string' ? input.floor.color : '#e2e8f0',
    },
    groups: input.version === 2 && Array.isArray(input.groups) ? input.groups : undefined,
    cameraViews:
      input.version === 2 && Array.isArray((input as unknown as SceneState).cameraViews)
        ? (input as unknown as SceneState).cameraViews
        : undefined,
    cameraFov:
      input.version === 2 && typeof (input as unknown as SceneState).cameraFov === 'number'
        ? (input as unknown as SceneState).cameraFov
        : undefined,
    aspectRatio:
      input.version === 2 ? (input as unknown as SceneState).aspectRatio : undefined,
    lighting: input.version === 2 ? (input as unknown as SceneState).lighting : undefined,
    background: input.version === 2 ? (input as unknown as SceneState).background : undefined,
    objects,
    assets: adaptAssets(input.assets),
    updatedAt: input.updatedAt ?? new Date().toISOString(),
  };
}

export function parseSceneJson(jsonText: string): SceneState {
  const parsed = JSON.parse(jsonText) as LegacyScene;
  return adaptLegacySceneToV2(parsed);
}

export function serializeSceneJson(scene: SceneState): string {
  return JSON.stringify(
    {
      ...scene,
      updatedAt: new Date().toISOString(),
    },
    null,
    2,
  );
}

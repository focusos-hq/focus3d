import * as THREE from 'three';
import type { AssetStore } from './assetStore';
import type { ArtworkSlotSpec, SceneObject } from '../types/scene';

function applySlotTransformToTexture(tex: THREE.Texture, spec: ArtworkSlotSpec): void {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.center.set(0.5, 0.5);
  tex.offset.set(spec.offsetX ?? 0, spec.offsetY ?? 0);
  tex.rotation = THREE.MathUtils.degToRad(spec.rotationDeg ?? 0);
  tex.needsUpdate = true;
}

function buildOverlayMesh(
  slot: 'body' | 'lid',
  kind: SceneObject['kind'],
  spec: ArtworkSlotSpec,
  tex: THREE.Texture,
): THREE.Mesh {
  applySlotTransformToTexture(tex, spec);

  let geo: THREE.BufferGeometry;
  if (slot === 'lid') {
    geo =
      kind === 'cylinder'
        ? new THREE.CircleGeometry(0.49, 48)
        : new THREE.PlaneGeometry(0.96, 0.96);
  } else {
    const heightRatio = Math.min(1, Math.max(0.1, spec.heightRatio ?? 0.72));
    geo =
      kind === 'cylinder'
        ? new THREE.CylinderGeometry(0.504, 0.504, heightRatio, 48, 1, true)
        : new THREE.PlaneGeometry(0.96, heightRatio);
  }

  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    transparent: true,
    alphaTest: 0.01,
    roughness: 0.4,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    side: THREE.DoubleSide,
  });

  const overlay = new THREE.Mesh(geo, mat);
  overlay.name = `__artwork_${slot}`;
  if (slot === 'lid') {
    overlay.position.set(0, 0.503, 0);
    overlay.rotation.set(-Math.PI / 2, 0, 0);
  } else if (kind === 'cylinder') {
    overlay.rotation.set(0, THREE.MathUtils.degToRad(spec.seamDeg ?? 0), 0);
  } else {
    overlay.position.set(0, 0, 0.503);
  }

  return overlay;
}

export function clearArtworkOverlays(parent: THREE.Object3D): void {
  const toRemove = parent.children.filter((c) => c.name.startsWith('__artwork_'));
  for (const child of toRemove) {
    parent.remove(child);
    const m = child as THREE.Mesh;
    m.geometry?.dispose();
    const mat = m.material as THREE.MeshStandardMaterial | undefined;
    mat?.map?.dispose();
    mat?.dispose();
  }
}

export function syncArtworkOverlays(
  parent: THREE.Mesh,
  obj: SceneObject,
  assetStore: AssetStore,
  textureLoader: THREE.TextureLoader,
): void {
  const bodyKey = obj.artworks?.body ? JSON.stringify(obj.artworks.body) : '';
  const lidKey = obj.artworks?.lid ? JSON.stringify(obj.artworks.lid) : '';
  const combinedKey = `${obj.kind}|${bodyKey}|${lidKey}`;
  if (parent.userData.artworkKey === combinedKey) return;
  parent.userData.artworkKey = combinedKey;

  clearArtworkOverlays(parent);

  const slots: Array<['body' | 'lid', ArtworkSlotSpec | undefined]> = [
    ['body', obj.artworks?.body],
    ['lid', obj.artworks?.lid],
  ];

  for (const [slotName, spec] of slots) {
    if (!spec) continue;
    const url = assetStore.getObjectUrl(spec.assetRef);
    if (!url) continue;

    textureLoader.load(url, (tex) => {
      if (parent.userData.artworkKey !== combinedKey) {
        tex.dispose();
        return;
      }
      const overlay = buildOverlayMesh(slotName, obj.kind, spec, tex);
      parent.add(overlay);
    });
  }
}

export async function addArtworkOverlaysAsync(
  parent: THREE.Mesh,
  obj: SceneObject,
  assetStore: AssetStore,
  textureLoader: THREE.TextureLoader,
  disposables: Array<{ dispose: () => void }>,
): Promise<void> {
  const slots: Array<['body' | 'lid', ArtworkSlotSpec | undefined]> = [
    ['body', obj.artworks?.body],
    ['lid', obj.artworks?.lid],
  ];
  for (const [slotName, spec] of slots) {
    if (!spec) continue;
    const url = assetStore.getObjectUrl(spec.assetRef);
    if (!url) continue;
    try {
      const tex = await new Promise<THREE.Texture>((resolve, reject) => {
        textureLoader.load(url, resolve, undefined, reject);
      });
      const overlay = buildOverlayMesh(slotName, obj.kind, spec, tex);
      parent.add(overlay);
      disposables.push(tex, overlay.geometry, overlay.material as THREE.Material);
    } catch {
      // ignore missing texture during export
    }
  }
}

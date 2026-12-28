import * as THREE from 'three';
import type { AssetStore } from './assetStore';
import type { ArtworkSlotSpec, SceneObject } from '../types/scene';

import { getSlotDimensionsMm, type ArtworkSlotName } from './artworkMath';
export type { ArtworkSlotName };

export interface ArtworkGuideOptions {
  showGuide: boolean;
  guideOpacity?: number;
  forceGuideOverArtwork?: boolean;
  cleanPreview?: boolean;
}

export function isLidObject(obj: SceneObject): boolean {
  const part = (obj.partId ?? '').toLowerCase();
  const name = obj.name.toLowerCase();
  return part.includes('lid') || name.includes('lid') || (obj.kind === 'cylinder' && obj.scale.y <= 0.025);
}

export function getDefaultSlotsForObject(obj: SceneObject): ArtworkSlotName[] {
  if (obj.kind === 'model' || obj.kind === 'sphere' || obj.kind === 'torus' || obj.contents) return [];
  if (obj.partId?.startsWith('PROP-')) return [];
  if (isLidObject(obj)) return ['lid'];
  if (obj.kind === 'cylinder' || obj.kind === 'box') {
    return obj.artworks?.lid ? ['body', 'lid'] : ['body'];
  }
  return ['body'];
}

function createGuideTexture(
  slot: ArtworkSlotName,
  dimLabel: string,
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Crisp white surface
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);

    // Light-gray fine grid
    const step = 32;
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    for (let i = 0; i <= size; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }

    // Major grid lines every 4 cells
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.5;
    for (let i = 0; i <= size; i += step * 4) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }

    // Border / seam indicator
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 4;
    if (slot === 'lid') {
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, size / 2 - 6, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.strokeRect(2, 2, size - 4, size - 4);
      // Seam lines at left/right edges (dashed indigo)
      ctx.save();
      ctx.setLineDash([8, 6]);
      ctx.strokeStyle = '#8b7cf8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(4, 0);
      ctx.lineTo(4, size);
      ctx.moveTo(size - 4, 0);
      ctx.lineTo(size - 4, size);
      ctx.stroke();
      ctx.restore();
    }

    // Front centerline
    ctx.save();
    ctx.setLineDash([10, 6]);
    ctx.strokeStyle = '#6353f1';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(size / 2, 0);
    ctx.lineTo(size / 2, size);
    ctx.stroke();
    if (slot === 'lid') {
      ctx.beginPath();
      ctx.moveTo(0, size / 2);
      ctx.lineTo(size, size / 2);
      ctx.stroke();
    }
    ctx.restore();

    // Dimension & action pill in center
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    const boxW = 300;
    const boxH = 74;
    const bx = (size - boxW) / 2;
    const by = (size - boxH) / 2;
    ctx.beginPath();
    ctx.roundRect(bx, by, boxW, boxH, 16);
    ctx.fill();
    ctx.strokeStyle = '#c4b5fd';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#4c3ce6';
    ctx.font = 'bold 20px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(slot === 'lid' ? 'LID ARTWORK' : 'BODY WRAP', size / 2, by + 24);

    ctx.fillStyle = '#334155';
    ctx.font = '600 16px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(dimLabel, size / 2, by + 50);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function applySlotTransformToTexture(tex: THREE.Texture, spec: ArtworkSlotSpec): void {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.center.set(0.5, 0.5);
  const sx = THREE.MathUtils.clamp(spec.scaleX ?? 1, 0.1, 4);
  const sy = THREE.MathUtils.clamp(spec.scaleY ?? 1, 0.1, 4);
  tex.repeat.set(1 / sx, 1 / sy);
  tex.offset.set(-(spec.offsetX ?? 0) / sx, -(spec.offsetY ?? 0) / sy);
  tex.rotation = THREE.MathUtils.degToRad(spec.rotationDeg ?? 0);
  tex.needsUpdate = true;
}

function buildOverlayGeometry(
  slot: ArtworkSlotName,
  kind: SceneObject['kind'],
  heightRatio: number,
  radiusOffset = 0,
  coverageDeg = 360,
): THREE.BufferGeometry {
  if (slot === 'lid') {
    return kind === 'cylinder'
      ? new THREE.CircleGeometry(0.49, 48)
      : new THREE.PlaneGeometry(0.96, 0.96);
  }
  if (kind === 'cylinder') {
    const clampedDeg = Math.min(360, Math.max(1, coverageDeg));
    const thetaLength = THREE.MathUtils.degToRad(clampedDeg);
    const thetaStart = -thetaLength / 2;
    const radialSegs = Math.max(12, Math.round((48 * clampedDeg) / 360));
    return new THREE.CylinderGeometry(
      0.504 + radiusOffset,
      0.504 + radiusOffset,
      heightRatio,
      radialSegs,
      1,
      true,
      thetaStart,
      thetaLength,
    );
  }
  return new THREE.PlaneGeometry(0.96, heightRatio);
}

function positionOverlayMesh(
  mesh: THREE.Mesh,
  slot: ArtworkSlotName,
  kind: SceneObject['kind'],
  spec?: ArtworkSlotSpec,
  inwardOffset = 0,
): void {
  if (slot === 'lid') {
    mesh.position.set(0, 0.503 - inwardOffset, 0);
    mesh.rotation.set(-Math.PI / 2, 0, 0);
  } else if (kind === 'cylinder') {
    mesh.position.set(0, spec?.offsetY ? THREE.MathUtils.clamp(spec.offsetY, -0.25, 0.25) : 0, 0);
    mesh.rotation.set(0, THREE.MathUtils.degToRad(spec?.seamDeg ?? 0), 0);
  } else {
    mesh.position.set(0, spec?.offsetY ? THREE.MathUtils.clamp(spec.offsetY, -0.25, 0.25) : 0, 0.503 - inwardOffset);
  }
}

function applyBackTransformToTexture(tex: THREE.Texture, spec: ArtworkSlotSpec): void {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.center.set(0.5, 0.5);
  const sx = THREE.MathUtils.clamp(spec.backScaleX ?? 1, 0.1, 4);
  const sy = THREE.MathUtils.clamp(spec.backScaleY ?? 1, 0.1, 4);
  // Flip X so inner-facing BackSide image reads properly from inside/through PET
  tex.repeat.set(-1 / sx, 1 / sy);
  tex.offset.set((spec.backOffsetX ?? 0) / sx, -(spec.backOffsetY ?? 0) / sy);
  tex.rotation = THREE.MathUtils.degToRad(spec.backRotationDeg ?? 0);
  tex.needsUpdate = true;
}

function buildOverlayMesh(
  slot: 'body' | 'lid',
  kind: SceneObject['kind'],
  spec: ArtworkSlotSpec,
  tex: THREE.Texture,
): THREE.Mesh {
  applySlotTransformToTexture(tex, spec);
  const heightRatio = Math.min(1, Math.max(0.1, spec.heightRatio ?? 0.72));
  const coverageDeg = slot === 'body' ? (spec.coverageDeg ?? 360) : 360;
  const slotOpacity = THREE.MathUtils.clamp(spec.opacity ?? 1, 0, 1);
  const geo = buildOverlayGeometry(slot, kind, heightRatio, 0, coverageDeg);
  const isClearBack = !spec.backMode || spec.backMode === 'clear';

  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    transparent: true,
    opacity: slotOpacity,
    alphaTest: 0.004,
    depthWrite: slotOpacity >= 0.99,
    roughness: 0.4,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    side: isClearBack ? THREE.DoubleSide : THREE.FrontSide,
  });

  // Clip UVs outside [0, 1] so scaled-down artwork has clean transparent margins
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      #ifdef USE_MAP
        if (vMapUv.x < 0.0 || vMapUv.x > 1.0 || vMapUv.y < 0.0 || vMapUv.y > 1.0) {
          discard;
        }
      #endif`,
    );
  };

  const overlay = new THREE.Mesh(geo, mat);
  overlay.name = `__artwork_${slot}`;
  overlay.renderOrder = slot === 'lid' ? 3 : 2;
  overlay.userData.artworkSlot = slot;
  positionOverlayMesh(overlay, slot, kind, spec);
  return overlay;
}

function buildBackingMesh(
  slot: 'body' | 'lid',
  kind: SceneObject['kind'],
  spec: ArtworkSlotSpec,
  backTex?: THREE.Texture,
): THREE.Mesh | null {
  const mode = spec.backMode;
  if (!mode || mode === 'clear') return null;

  const heightRatio = Math.min(1, Math.max(0.1, spec.heightRatio ?? 0.72));
  const coverageDeg = slot === 'body' ? (spec.coverageDeg ?? 360) : 360;
  const backOpacity = THREE.MathUtils.clamp(spec.backOpacity ?? 1, 0, 1);
  const geo = buildOverlayGeometry(slot, kind, heightRatio, -0.0012, coverageDeg);

  if (backTex && mode === 'image') {
    applyBackTransformToTexture(backTex, spec);
  }

  const mat = new THREE.MeshStandardMaterial({
    color: mode === 'white' ? '#ffffff' : mode === 'image' ? '#ffffff' : (spec.backColor || '#ffffff'),
    map: mode === 'image' ? backTex ?? null : null,
    transparent: backOpacity < 0.99 || mode === 'image',
    opacity: backOpacity,
    alphaTest: mode === 'image' ? 0.004 : 0,
    depthWrite: backOpacity >= 0.99,
    roughness: 0.72,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    side: THREE.BackSide,
  });

  if (mode === 'image' && backTex) {
    mat.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        #ifdef USE_MAP
          if (vMapUv.x < 0.0 || vMapUv.x > 1.0 || vMapUv.y < 0.0 || vMapUv.y > 1.0) {
            discard;
          }
        #endif`,
      );
    };
  }

  const backing = new THREE.Mesh(geo, mat);
  backing.name = `__artwork_back_${slot}`;
  backing.renderOrder = slot === 'lid' ? 2 : 1;
  backing.userData.artworkSlot = slot;
  positionOverlayMesh(backing, slot, kind, spec, 0.0006);
  return backing;
}

function buildGuideMesh(
  slot: ArtworkSlotName,
  obj: SceneObject,
  spec: ArtworkSlotSpec | undefined,
  guideOpacity = 0.4,
): THREE.Mesh {
  const heightRatio = Math.min(1, Math.max(0.1, spec?.heightRatio ?? 0.72));
  const coverageDeg = slot === 'body' ? (spec?.coverageDeg ?? 360) : 360;
  const dims = getSlotDimensionsMm(obj, slot, heightRatio, coverageDeg);
  const tex = createGuideTexture(slot, dims.label);
  const geo = buildOverlayGeometry(slot, obj.kind, heightRatio, 0, coverageDeg);
  const clampedGuideOpacity = THREE.MathUtils.clamp(guideOpacity, 0, 1);

  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    transparent: true,
    opacity: clampedGuideOpacity,
    depthWrite: false,
    roughness: 0.85,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    side: THREE.DoubleSide,
  });

  const guide = new THREE.Mesh(geo, mat);
  guide.name = `__artwork_guide_${slot}`;
  guide.renderOrder = 2;
  guide.userData.artworkSlot = slot;
  guide.userData.isArtworkGuide = true;
  positionOverlayMesh(guide, slot, obj.kind, spec);
  return guide;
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
  guideOptions: ArtworkGuideOptions = { showGuide: false },
): void {
  const bodyGeomKey = obj.artworks?.body
    ? `${obj.artworks.body.assetRef}|${obj.artworks.body.heightRatio ?? 0.72}|${obj.artworks.body.coverageDeg ?? 360}|${obj.artworks.body.backMode ?? ''}|${obj.artworks.body.backAssetRef ?? ''}`
    : '';
  const lidGeomKey = obj.artworks?.lid
    ? `${obj.artworks.lid.assetRef}|${obj.artworks.lid.heightRatio ?? 0.72}|${obj.artworks.lid.backMode ?? ''}|${obj.artworks.lid.backAssetRef ?? ''}`
    : '';
  const scaleKey = `${obj.scale.x}|${obj.scale.y}|${obj.scale.z}`;
  const guideOpacity = guideOptions.guideOpacity ?? 0.4;
  const guideKey = `${guideOptions.showGuide ? 1 : 0}|${guideOpacity}|${guideOptions.forceGuideOverArtwork ? 1 : 0}|${guideOptions.cleanPreview ? 1 : 0}`;
  const structKey = `${obj.kind}|${obj.partId ?? ''}|${obj.name}|${scaleKey}|${bodyGeomKey}|${lidGeomKey}|${guideKey}`;

  // Fast-path in-place update when only UV transform / opacity / seam / backColor changed
  if (parent.userData.artworkStructKey === structKey) {
    const slots: Array<[ArtworkSlotName, ArtworkSlotSpec | undefined]> = [
      ['body', obj.artworks?.body],
      ['lid', obj.artworks?.lid],
    ];
    for (const [slotName, spec] of slots) {
      if (!spec?.assetRef) continue;
      const existing = parent.children.find((c) => c.name === `__artwork_${slotName}`) as
        | THREE.Mesh
        | undefined;
      if (existing) {
        const mat = existing.material as THREE.MeshStandardMaterial;
        if (mat.map) {
          applySlotTransformToTexture(mat.map, spec);
        }
        const nextOpacity = THREE.MathUtils.clamp(spec.opacity ?? 1, 0, 1);
        mat.opacity = nextOpacity;
        mat.depthWrite = nextOpacity >= 0.99;
        mat.needsUpdate = true;
        positionOverlayMesh(existing, slotName, obj.kind, spec);
      }

      const backMesh = parent.children.find((c) => c.name === `__artwork_back_${slotName}`) as
        | THREE.Mesh
        | undefined;
      if (backMesh) {
        const bMat = backMesh.material as THREE.MeshStandardMaterial;
        if (spec.backMode === 'solid') {
          bMat.color.set(spec.backColor || '#ffffff');
        }
        if (bMat.map && spec.backMode === 'image') {
          applyBackTransformToTexture(bMat.map, spec);
        }
        const nextBackOp = THREE.MathUtils.clamp(spec.backOpacity ?? 1, 0, 1);
        bMat.opacity = nextBackOp;
        bMat.transparent = nextBackOp < 0.99 || spec.backMode === 'image';
        bMat.depthWrite = nextBackOp >= 0.99;
        bMat.needsUpdate = true;
        positionOverlayMesh(backMesh, slotName, obj.kind, spec, 0.0006);
      }
    }
    return;
  }

  parent.userData.artworkStructKey = structKey;
  const combinedKey = `${structKey}|${Date.now()}`;
  parent.userData.artworkKey = combinedKey;

  clearArtworkOverlays(parent);

  const defaultSlots = getDefaultSlotsForObject(obj);
  const allSlots = Array.from(
    new Set<ArtworkSlotName>([
      ...defaultSlots,
      ...(obj.artworks?.body ? (['body'] as const) : []),
      ...(obj.artworks?.lid ? (['lid'] as const) : []),
    ]),
  );

  for (const slotName of allSlots) {
    const spec = obj.artworks?.[slotName];
    const url = spec?.assetRef ? assetStore.getObjectUrl(spec.assetRef) : undefined;
    const shouldShowGuide =
      Boolean(guideOptions.showGuide) &&
      !guideOptions.cleanPreview &&
      (!url || Boolean(guideOptions.forceGuideOverArtwork));

    if (shouldShowGuide) {
      const guide = buildGuideMesh(slotName, obj, spec, guideOpacity);
      parent.add(guide);
      continue;
    }

    if (!spec || !url) continue;

    textureLoader.load(url, (tex) => {
      if (parent.userData.artworkKey !== combinedKey) {
        tex.dispose();
        return;
      }
      const overlay = buildOverlayMesh(slotName, obj.kind, spec, tex);
      parent.add(overlay);
    });

    if (spec.backMode === 'image' && spec.backAssetRef) {
      const backUrl = assetStore.getObjectUrl(spec.backAssetRef);
      if (backUrl) {
        textureLoader.load(backUrl, (backTex) => {
          if (parent.userData.artworkKey !== combinedKey) {
            backTex.dispose();
            return;
          }
          const backing = buildBackingMesh(slotName, obj.kind, spec, backTex);
          if (backing) parent.add(backing);
        });
      }
    } else if (spec.backMode === 'white' || spec.backMode === 'solid') {
      const backing = buildBackingMesh(slotName, obj.kind, spec);
      if (backing) parent.add(backing);
    }
  }
}

export async function addArtworkOverlaysAsync(
  parent: THREE.Mesh,
  obj: SceneObject,
  assetStore: AssetStore,
  textureLoader: THREE.TextureLoader,
  disposables: Array<{ dispose: () => void }>,
): Promise<void> {
  const slots: Array<[ArtworkSlotName, ArtworkSlotSpec | undefined]> = [
    ['body', obj.artworks?.body],
    ['lid', obj.artworks?.lid],
  ];
  for (const [slotName, spec] of slots) {
    if (!spec?.assetRef) continue;
    const url = assetStore.getObjectUrl(spec.assetRef);
    if (!url) continue;
    try {
      const tex = await new Promise<THREE.Texture>((resolve, reject) => {
        textureLoader.load(url, resolve, undefined, reject);
      });
      const overlay = buildOverlayMesh(slotName, obj.kind, spec, tex);
      parent.add(overlay);
      disposables.push(tex, overlay.geometry, overlay.material as THREE.Material);

      if (spec.backMode === 'image' && spec.backAssetRef) {
        const backUrl = assetStore.getObjectUrl(spec.backAssetRef);
        if (backUrl) {
          const backTex = await new Promise<THREE.Texture>((resolve, reject) => {
            textureLoader.load(backUrl, resolve, undefined, reject);
          });
          const backing = buildBackingMesh(slotName, obj.kind, spec, backTex);
          if (backing) {
            parent.add(backing);
            disposables.push(backTex, backing.geometry, backing.material as THREE.Material);
          }
        }
      } else if (spec.backMode === 'white' || spec.backMode === 'solid') {
        const backing = buildBackingMesh(slotName, obj.kind, spec);
        if (backing) {
          parent.add(backing);
          disposables.push(backing.geometry, backing.material as THREE.Material);
        }
      }
    } catch {
      // ignore missing texture during export
    }
  }
}

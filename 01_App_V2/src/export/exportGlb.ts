import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { addArtworkOverlaysAsync } from '../assets/artworkOverlay';
import type { AssetStore } from '../assets/assetStore';
import type { SceneObject, SceneState } from '../types/scene';

export interface BlenderExportReport {
  exportedObjects: number;
  missingAssets: string[];
  notes: string[];
}

function createExportGeometry(kind: SceneObject['kind']): THREE.BufferGeometry {
  switch (kind) {
    case 'cylinder':
      return new THREE.CylinderGeometry(0.5, 0.5, 1, 48);
    case 'sphere':
      return new THREE.SphereGeometry(0.5, 36, 28);
    case 'torus':
      return new THREE.TorusGeometry(0.42, 0.08, 24, 56);
    case 'plane':
      return new THREE.BoxGeometry(1, 1, 0.06);
    case 'model':
    case 'box':
    default:
      return new THREE.BoxGeometry(1, 1, 1);
  }
}

function loadTextureAsync(loader: THREE.TextureLoader, url: string): Promise<THREE.Texture> {
  return new Promise((resolve, reject) => {
    loader.load(
      url,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        resolve(tex);
      },
      undefined,
      (err) => reject(err),
    );
  });
}

function loadGltfAsync(loader: GLTFLoader, url: string): Promise<THREE.Group> {
  return new Promise((resolve, reject) => {
    loader.load(url, (gltf) => resolve(gltf.scene), undefined, (err) => reject(err));
  });
}

export function inspectBlenderExportReadiness(
  sceneState: SceneState,
  assetStore: AssetStore,
): BlenderExportReport {
  const missingAssets: string[] = [];
  let exportedObjects = 0;

  for (const obj of sceneState.objects) {
    if (obj.visible === false) continue;
    exportedObjects += 1;
    if (obj.assetRef && !assetStore.getObjectUrl(obj.assetRef)) {
      missingAssets.push(`${obj.name} (${obj.assetRef})`);
    }
    if (obj.artworks?.body?.assetRef && !assetStore.getObjectUrl(obj.artworks.body.assetRef)) {
      missingAssets.push(`${obj.name} · Body Wrap`);
    }
    if (obj.artworks?.lid?.assetRef && !assetStore.getObjectUrl(obj.artworks.lid.assetRef)) {
      missingAssets.push(`${obj.name} · Lid Artwork`);
    }
  }

  return {
    exportedObjects,
    missingAssets,
    notes: [
      'หน่วยขนาดเป็น Meter ตรงสเกลจริง (เช่น HC8010 Ø80×H100mm = 0.08×0.10m)',
      'ฉลาก Body/Lid และ Opacity ถูกส่งออกเป็น Mesh + Texture แยกบนตัวสินค้า',
      'วัสดุ Clear PET ใน Blender ควรปรับ Transmission / IOR เพิ่มใน Shader Editor หรือใช้ Blender Studio Template (V2-053)',
    ],
  };
}

export async function exportSceneToBlenderGlb(
  sceneState: SceneState,
  assetStore: AssetStore,
): Promise<BlenderExportReport> {
  const report = inspectBlenderExportReadiness(sceneState, assetStore);
  const exportScene = new THREE.Scene();
  exportScene.name = sceneState.projectName || 'Focus3D_Export';

  const gltfLoader = new GLTFLoader();
  const textureLoader = new THREE.TextureLoader();
  const disposables: Array<{ dispose: () => void }> = [];

  for (const obj of sceneState.objects) {
    if (obj.visible === false) continue;
    const assetUrl = obj.assetRef ? assetStore.getObjectUrl(obj.assetRef) : undefined;

    if (obj.kind === 'model' && assetUrl) {
      try {
        const model = await loadGltfAsync(gltfLoader, assetUrl);
        model.name = obj.name;
        model.position.set(obj.position.x, obj.position.y, obj.position.z);
        model.rotation.set(
          THREE.MathUtils.degToRad(obj.rotation.x),
          THREE.MathUtils.degToRad(obj.rotation.y),
          THREE.MathUtils.degToRad(obj.rotation.z),
        );
        model.scale.set(obj.scale.x, obj.scale.y, obj.scale.z);
        model.traverse((child) => {
          const m = child as THREE.Mesh;
          if (m.isMesh) {
            if (m.geometry) disposables.push(m.geometry);
            if (Array.isArray(m.material)) {
              m.material.forEach((mat) => disposables.push(mat));
            } else if (m.material) {
              disposables.push(m.material);
            }
          }
        });
        exportScene.add(model);
        continue;
      } catch {
        // fallback to primitive below
      }
    }

    const geo = createExportGeometry(obj.kind);
    let tex: THREE.Texture | null = null;
    if (assetUrl && obj.kind !== 'model') {
      try {
        tex = await loadTextureAsync(textureLoader, assetUrl);
        disposables.push(tex);
      } catch {
        tex = null;
      }
    }

    const finish = obj.finish ?? 'matte';
    const mat = new THREE.MeshStandardMaterial({
      name: `${obj.name}_Mat`,
      color: tex ? '#ffffff' : obj.color,
      map: tex,
      roughness: finish === 'clear' ? 0.08 : finish === 'glossy' ? 0.16 : 0.72,
      metalness: finish === 'glossy' ? 0.1 : 0.04,
      transparent: finish === 'clear',
      opacity: finish === 'clear' ? 0.36 : 1.0,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = obj.name;
    mesh.position.set(obj.position.x, obj.position.y, obj.position.z);
    mesh.rotation.set(
      THREE.MathUtils.degToRad(obj.rotation.x),
      THREE.MathUtils.degToRad(obj.rotation.y),
      THREE.MathUtils.degToRad(obj.rotation.z),
    );
    mesh.scale.set(obj.scale.x, obj.scale.y, obj.scale.z);

    await addArtworkOverlaysAsync(mesh, obj, assetStore, textureLoader, disposables);
    exportScene.add(mesh);
    disposables.push(geo, mat);
  }

  // Export configured directional lights as glTF punctual lights
  if (sceneState.lighting) {
    const isPackaging = sceneState.workspace === 'packaging';
    const radius = isPackaging ? 0.9 : 9.0;
    const addDirLight = (
      name: string,
      cfg: NonNullable<SceneState['lighting']>['key'],
    ) => {
      if (!cfg.enabled) return;
      const light = new THREE.DirectionalLight(cfg.color, cfg.intensity);
      light.name = name;
      const rad = THREE.MathUtils.degToRad(cfg.angleDeg);
      light.position.set(
        Math.sin(rad) * radius,
        cfg.elevation * (isPackaging ? 1 : 9),
        Math.cos(rad) * radius,
      );
      exportScene.add(light);
    };
    addDirLight('KeyLight', sceneState.lighting.key);
    addDirLight('FillLight', sceneState.lighting.fill);
    addDirLight('RimLight', sceneState.lighting.rim);
  }

  const exporter = new GLTFExporter();
  const glbBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    exporter.parse(
      exportScene,
      (result) => {
        if (result instanceof ArrayBuffer) {
          resolve(result);
        } else {
          reject(new Error('GLTFExporter did not return binary ArrayBuffer'));
        }
      },
      (err) => reject(err instanceof Error ? err : new Error(String(err))),
      { binary: true },
    );
  });

  const blob = new Blob([glbBuffer], { type: 'model/gltf-binary' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName =
    (sceneState.projectName || 'focus-3d-blender').replace(/[^\w\s-]/g, '').trim() ||
    'focus-3d-blender';
  a.href = url;
  a.download = `${safeName}-blender.glb`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  for (const item of disposables) {
    item.dispose();
  }

  return report;
}

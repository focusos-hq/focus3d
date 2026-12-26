import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { addArtworkOverlaysAsync } from '../assets/artworkOverlay';
import type { AssetStore } from '../assets/assetStore';
import type { SceneObject, SceneState } from '../types/scene';

export type ExportResolution = 'hd' | '4k' | 'square';
export type ExportBackground = 'studio' | 'white' | 'transparent';
export type ExportCameraAngle = 'iso' | 'front' | 'top' | 'side';

export interface PngExportOptions {
  resolution: ExportResolution;
  background: ExportBackground;
  cameraAngle: ExportCameraAngle;
  showGrid: boolean;
  keyLight?: number;
  fillLight?: number;
}

const RESOLUTION_MAP: Record<ExportResolution, { width: number; height: number }> = {
  hd: { width: 1920, height: 1080 },
  '4k': { width: 3840, height: 2160 },
  square: { width: 2048, height: 2048 },
};

function createPrimitiveGeometry(kind: SceneObject['kind']): THREE.BufferGeometry {
  switch (kind) {
    case 'cylinder':
      return new THREE.CylinderGeometry(0.5, 0.5, 1, 32);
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
    loader.load(
      url,
      (gltf) => resolve(gltf.scene),
      undefined,
      (err) => reject(err),
    );
  });
}

export async function renderSceneToPngDataUrl(
  sceneState: SceneState,
  assetStore: AssetStore,
  options: PngExportOptions,
  previewScale = 1,
): Promise<string> {
  const baseSize = RESOLUTION_MAP[options.resolution];
  const width = Math.max(320, Math.round(baseSize.width * previewScale));
  const height = Math.max(240, Math.round(baseSize.height * previewScale));

  const scene = new THREE.Scene();
  if (options.background === 'studio') {
    scene.background = new THREE.Color('#f1f5f9');
  } else if (options.background === 'white') {
    scene.background = new THREE.Color('#ffffff');
  } else {
    scene.background = null;
  }

  const camera = new THREE.PerspectiveCamera(45, width / height, 0.001, 500);
  const isPackaging = sceneState.workspace === 'packaging';

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: options.background === 'transparent',
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const ambient = new THREE.AmbientLight(0xffffff, options.fillLight ?? 0.85);
  scene.add(ambient);

  const dirLight = new THREE.DirectionalLight(0xffffff, options.keyLight ?? 1.1);
  dirLight.position.set(isPackaging ? 0.6 : 6, isPackaging ? 1.0 : 10, isPackaging ? 0.7 : 7);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.set(2048, 2048);
  scene.add(dirLight);

  const disposables: Array<{ dispose: () => void }> = [];
  const maxSpan = isPackaging
    ? Math.max(sceneState.floor.width, sceneState.floor.depth, 0.3)
    : Math.max(sceneState.floor.width, sceneState.floor.depth, 6);

  if (options.background !== 'transparent') {
    const floorGeo = new THREE.PlaneGeometry(sceneState.floor.width, sceneState.floor.depth);
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.9,
      metalness: 0.02,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);
    disposables.push(floorGeo, floorMat);
  }

  if (options.showGrid) {
    const divisions = isPackaging
      ? Math.max(10, Math.round(maxSpan / 0.01))
      : Math.round(maxSpan * 2);
    const grid = new THREE.GridHelper(maxSpan, divisions, 0x94a3b8, 0xcbd5e1);
    grid.position.y = isPackaging ? 0.0005 : 0.002;
    scene.add(grid);
    disposables.push(grid);
  }

  const gltfLoader = new GLTFLoader();
  const textureLoader = new THREE.TextureLoader();
  const productBox = new THREE.Box3();

  for (const obj of sceneState.objects) {
    if (obj.visible === false) continue;
    const assetUrl = obj.assetRef ? assetStore.getObjectUrl(obj.assetRef) : undefined;

    if (obj.kind === 'model' && assetUrl) {
      try {
        const model = await loadGltfAsync(gltfLoader, assetUrl);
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
            m.castShadow = true;
            m.receiveShadow = true;
            if (m.geometry) disposables.push(m.geometry);
            if (Array.isArray(m.material)) {
              m.material.forEach((mat) => disposables.push(mat));
            } else if (m.material) {
              disposables.push(m.material);
            }
          }
        });
        scene.add(model);
        productBox.expandByObject(model);
        continue;
      } catch {
        // fallback to placeholder box below
      }
    }

    const geo = createPrimitiveGeometry(obj.kind);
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
      color: tex ? '#ffffff' : obj.color,
      map: tex,
      roughness: finish === 'clear' ? 0.12 : finish === 'glossy' ? 0.18 : 0.68,
      metalness: finish === 'glossy' ? 0.12 : 0.05,
      transparent: finish === 'clear',
      opacity: finish === 'clear' ? 0.34 : 1,
      depthWrite: finish !== 'clear',
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(obj.position.x, obj.position.y, obj.position.z);
    mesh.rotation.set(
      THREE.MathUtils.degToRad(obj.rotation.x),
      THREE.MathUtils.degToRad(obj.rotation.y),
      THREE.MathUtils.degToRad(obj.rotation.z),
    );
    mesh.scale.set(obj.scale.x, obj.scale.y, obj.scale.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    await addArtworkOverlaysAsync(mesh, obj, assetStore, textureLoader, disposables);
    scene.add(mesh);
    productBox.expandByObject(mesh);
    disposables.push(geo, mat);
  }

  const frameBox =
    isPackaging && !productBox.isEmpty()
      ? productBox
      : new THREE.Box3(
          new THREE.Vector3(-maxSpan / 2, 0, -maxSpan / 2),
          new THREE.Vector3(maxSpan / 2, maxSpan * 0.45, maxSpan / 2),
        );
  const frameCenter = frameBox.getCenter(new THREE.Vector3());
  const frameSize = frameBox.getSize(new THREE.Vector3());
  const frameSpan = Math.max(frameSize.x, frameSize.y, frameSize.z, 0.04);
  const dist = Math.max(0.12, (frameSpan / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) * 1.65);

  switch (options.cameraAngle) {
    case 'front':
      camera.position.set(frameCenter.x, frameCenter.y, frameCenter.z + dist);
      break;
    case 'top':
      camera.position.set(frameCenter.x, frameCenter.y + dist * 1.15, frameCenter.z + 0.001);
      break;
    case 'side':
      camera.position.set(frameCenter.x + dist, frameCenter.y, frameCenter.z);
      break;
    case 'iso':
    default:
      camera.position.set(
        frameCenter.x + dist * 0.65,
        frameCenter.y + dist * 0.42,
        frameCenter.z + dist * 0.78,
      );
      break;
  }
  camera.near = Math.max(0.001, dist / 200);
  camera.far = Math.max(200, dist * 50);
  camera.lookAt(frameCenter);
  camera.updateProjectionMatrix();

  renderer.render(scene, camera);
  const dataUrl = renderer.domElement.toDataURL('image/png');

  for (const item of disposables) {
    item.dispose();
  }
  renderer.dispose();

  return dataUrl;
}

import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { addArtworkOverlaysAsync } from '../assets/artworkOverlay';
import { buildCookieContentsInstancedMesh } from '../scene/cookieContents';
import { ATMOSPHERE_MOODS } from '../scene/packagingPresets';
import type { AssetStore } from '../assets/assetStore';
import type { CameraPose } from '../components/Viewport3D';
import type { AspectRatioPreset, SceneObject, SceneState } from '../types/scene';

export type ExportResolution = 'hd' | '4k' | 'square' | '4:5' | '16:9';
export type ExportBackground = 'studio' | 'white' | 'transparent';
export type ExportCameraAngle = 'current' | 'iso' | 'front' | 'top' | 'side';
export type RenderPreset = 'product-soft' | 'bright-clean' | 'warm' | 'booth-event';
export type RenderQuality = 'draft' | 'realistic' | 'high';
export type RenderFloorStyle = 'shadow' | 'solid' | 'none';

export interface RenderPresetConfig {
  label: string;
  bgColor: string;
  keyColor: string;
  keyLight: number;
  fillLight: number;
  exposure: number;
  lightAngleDeg: number;
  shadowIntensity: number;
  shadowSoftness: number;
}

export const RENDER_PRESETS: Record<RenderPreset, RenderPresetConfig> = {
  'product-soft': {
    label: 'Product Studio (Soft)',
    bgColor: '#f3f5fb',
    keyColor: '#ffffff',
    keyLight: 1.15,
    fillLight: 0.75,
    exposure: 1.05,
    lightAngleDeg: 38,
    shadowIntensity: 0.16,
    shadowSoftness: 4,
  },
  'bright-clean': {
    label: 'Bright Clean',
    bgColor: '#ffffff',
    keyColor: '#ffffff',
    keyLight: 1.35,
    fillLight: 1.0,
    exposure: 1.15,
    lightAngleDeg: 25,
    shadowIntensity: 0.1,
    shadowSoftness: 5,
  },
  warm: {
    label: 'Warm Editorial',
    bgColor: '#fcf6ef',
    keyColor: '#fff0db',
    keyLight: 1.2,
    fillLight: 0.7,
    exposure: 1.05,
    lightAngleDeg: 48,
    shadowIntensity: 0.2,
    shadowSoftness: 3.5,
  },
  'booth-event': {
    label: 'Booth / Event',
    bgColor: '#eef1f8',
    keyColor: '#f8fafc',
    keyLight: 1.4,
    fillLight: 0.6,
    exposure: 1.0,
    lightAngleDeg: 55,
    shadowIntensity: 0.24,
    shadowSoftness: 2.5,
  },
};

export interface PngExportOptions {
  resolution: ExportResolution;
  background: ExportBackground;
  cameraAngle: ExportCameraAngle;
  showGrid: boolean;
  aspectRatio?: AspectRatioPreset;
  cameraFov?: number;
  preset?: RenderPreset;
  quality?: RenderQuality;
  floorStyle?: RenderFloorStyle;
  keyLight?: number;
  fillLight?: number;
  exposure?: number;
  lightAngleDeg?: number;
  shadowIntensity?: number;
  shadowSoftness?: number;
  contrast?: number;
  saturation?: number;
  warmth?: number;
  currentCameraPose?: CameraPose | null;
}

const RESOLUTION_MAP: Record<ExportResolution, { width: number; height: number }> = {
  hd: { width: 1920, height: 1080 },
  '4k': { width: 3840, height: 2160 },
  square: { width: 2048, height: 2048 },
  '4:5': { width: 1600, height: 2000 },
  '16:9': { width: 2560, height: 1440 },
};

function createPrimitiveGeometry(kind: SceneObject['kind']): THREE.BufferGeometry {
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
  const preset = RENDER_PRESETS[options.preset ?? 'product-soft'];
  const quality = options.quality ?? 'high';
  const baseSize = RESOLUTION_MAP[options.resolution];
  const qualityScale = quality === 'draft' && previewScale === 1 ? 0.5 : previewScale;
  const width = Math.max(320, Math.round(baseSize.width * qualityScale));
  const height = Math.max(240, Math.round(baseSize.height * qualityScale));

  const scene = new THREE.Scene();
  const textureLoader = new THREE.TextureLoader();
  const disposables: Array<{ dispose: () => void }> = [];

  if (options.background === 'transparent') {
    scene.background = null;
  } else if (options.background === 'white') {
    scene.background = new THREE.Color('#ffffff');
  } else if (sceneState.background) {
    const bg = sceneState.background;
    if (bg.backdropMode === 'transparent') {
      scene.background = null;
    } else if (bg.backdropMode === 'solid') {
      scene.background = new THREE.Color(bg.solidColor ?? '#f8fafc');
    } else if (bg.backdropMode === 'image' && bg.imageAssetRef) {
      const bgUrl = assetStore.getObjectUrl(bg.imageAssetRef);
      if (bgUrl) {
        try {
          const bgTex = await loadTextureAsync(textureLoader, bgUrl);
          scene.background = bgTex;
          disposables.push(bgTex);
        } catch {
          scene.background = new THREE.Color(preset.bgColor);
        }
      } else {
        scene.background = new THREE.Color(preset.bgColor);
      }
    } else {
      const moodCfg = ATMOSPHERE_MOODS[bg.mood ?? 'clean-white'];
      const top = bg.backdropMode === 'gradient' ? (bg.gradientTop ?? '#ffffff') : moodCfg.bgTop;
      const bottom = bg.backdropMode === 'gradient' ? (bg.gradientBottom ?? '#e2e8f0') : moodCfg.bgBottom;
      const c = document.createElement('canvas');
      c.width = 16;
      c.height = 256;
      const ctx = c.getContext('2d');
      if (ctx) {
        const grad = ctx.createLinearGradient(0, 0, 0, 256);
        grad.addColorStop(0, top);
        grad.addColorStop(1, bottom);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 16, 256);
      }
      const gradTex = new THREE.CanvasTexture(c);
      gradTex.colorSpace = THREE.SRGBColorSpace;
      scene.background = gradTex;
      disposables.push(gradTex);
    }
  } else {
    scene.background = new THREE.Color(preset.bgColor);
  }

  const camera = new THREE.PerspectiveCamera(
    options.cameraFov ?? sceneState.cameraFov ?? 45,
    width / height,
    0.001,
    500,
  );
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
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = options.exposure ?? preset.exposure;

  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
  scene.environment = envTarget.texture;
  roomEnv.dispose();
  pmremGenerator.dispose();

  disposables.push(envTarget);

  const sceneLighting = sceneState.lighting;
  const ambient = new THREE.AmbientLight(
    0xffffff,
    options.fillLight ?? sceneLighting?.ambientIntensity ?? preset.fillLight,
  );
  scene.add(ambient);

  const angleRad = THREE.MathUtils.degToRad(
    options.lightAngleDeg ?? sceneLighting?.key.angleDeg ?? preset.lightAngleDeg,
  );
  const lightRadius = isPackaging ? 0.9 : 9.0;
  const dirLight = new THREE.DirectionalLight(
    sceneLighting?.key.color ?? preset.keyColor,
    sceneLighting && !sceneLighting.key.enabled
      ? 0
      : (options.keyLight ?? sceneLighting?.key.intensity ?? preset.keyLight),
  );
  dirLight.position.set(
    Math.sin(angleRad) * lightRadius,
    isPackaging ? 1.15 : 11.0,
    Math.cos(angleRad) * lightRadius,
  );
  dirLight.castShadow = true;
  const shadowMapSize = quality === 'high' ? 4096 : quality === 'realistic' ? 2048 : 1024;
  dirLight.shadow.mapSize.set(shadowMapSize, shadowMapSize);
  dirLight.shadow.radius =
    options.shadowSoftness ?? sceneLighting?.shadowSoftness ?? preset.shadowSoftness;
  dirLight.shadow.bias = -0.0002;
  dirLight.shadow.normalBias = 0.002;
  scene.add(dirLight);

  if (sceneLighting?.fill.enabled) {
    const fillRad = THREE.MathUtils.degToRad(sceneLighting.fill.angleDeg);
    const fillDir = new THREE.DirectionalLight(sceneLighting.fill.color, sceneLighting.fill.intensity);
    fillDir.position.set(
      Math.sin(fillRad) * lightRadius,
      sceneLighting.fill.elevation * (isPackaging ? 1 : 9),
      Math.cos(fillRad) * lightRadius,
    );
    scene.add(fillDir);
  }

  // Subtle rim light for clear PET & glossy edge separation
  const rimEnabled = sceneLighting ? sceneLighting.rim.enabled : true;
  if (rimEnabled) {
    const rimLight = new THREE.DirectionalLight(
      sceneLighting?.rim.color ?? '#eef2ff',
      sceneLighting?.rim.intensity ?? 0.45,
    );
    if (sceneLighting) {
      const rRad = THREE.MathUtils.degToRad(sceneLighting.rim.angleDeg);
      rimLight.position.set(
        Math.sin(rRad) * lightRadius,
        sceneLighting.rim.elevation * (isPackaging ? 1 : 9),
        Math.cos(rRad) * lightRadius,
      );
    } else {
      rimLight.position.set(-dirLight.position.x, dirLight.position.y * 0.7, -dirLight.position.z);
    }
    scene.add(rimLight);
  }

  const maxSpan = isPackaging
    ? Math.max(sceneState.floor.width, sceneState.floor.depth, 0.3)
    : Math.max(sceneState.floor.width, sceneState.floor.depth, 6);

  const floorStyle =
    options.floorStyle ?? (options.background === 'transparent' ? 'none' : 'shadow');
  const shadowOpacity = THREE.MathUtils.clamp(
    options.shadowIntensity ?? preset.shadowIntensity,
    0,
    0.6,
  );

  if (floorStyle !== 'none' && (shadowOpacity > 0 || floorStyle === 'solid')) {
    const floorGeo = new THREE.PlaneGeometry(
      Math.max(sceneState.floor.width * 2, maxSpan * 3),
      Math.max(sceneState.floor.depth * 2, maxSpan * 3),
    );
    const floorMat =
      floorStyle === 'solid'
        ? new THREE.MeshStandardMaterial({
            color: preset.bgColor,
            roughness: 0.88,
            metalness: 0.02,
          })
        : new THREE.ShadowMaterial({
            color: 0x0f172a,
            opacity: shadowOpacity,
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
    const grid = new THREE.GridHelper(maxSpan, divisions, 0xd4dce8, 0xe8edf5);
    grid.position.y = isPackaging ? 0.0005 : 0.002;
    scene.add(grid);
    disposables.push(grid);
  }

  const gltfLoader = new GLTFLoader();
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

    if (obj.contents) {
      const group = new THREE.Group();
      group.position.set(obj.position.x, obj.position.y, obj.position.z);
      group.rotation.set(
        THREE.MathUtils.degToRad(obj.rotation.x),
        THREE.MathUtils.degToRad(obj.rotation.y),
        THREE.MathUtils.degToRad(obj.rotation.z),
      );
      group.scale.set(obj.scale.x, obj.scale.y, obj.scale.z);
      const inst = buildCookieContentsInstancedMesh(obj.contents);
      group.add(inst);
      scene.add(group);
      productBox.expandByObject(group);
      disposables.push(inst.material as THREE.Material);
      continue;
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
    const isClear = finish === 'clear';
    const usePhysicalGlass = isClear && quality !== 'draft';
    const mat = isClear
      ? new THREE.MeshPhysicalMaterial({
          color: tex ? '#ffffff' : obj.color,
          map: tex,
          roughness: 0.05,
          metalness: 0.0,
          ior: 1.49,
          reflectivity: 0.95,
          specularIntensity: 1.0,
          clearcoat: 1.0,
          clearcoatRoughness: 0.04,
          transmission: usePhysicalGlass ? 0.88 : 0.0,
          thickness: 0.003,
          envMapIntensity: quality === 'high' ? 1.45 : 1.25,
          transparent: !usePhysicalGlass,
          opacity: usePhysicalGlass ? 1.0 : 0.34,
          depthWrite: usePhysicalGlass,
        })
      : new THREE.MeshPhysicalMaterial({
          color: tex ? '#ffffff' : obj.color,
          map: tex,
          roughness: finish === 'glossy' ? 0.14 : 0.72,
          metalness: finish === 'glossy' ? 0.08 : 0.04,
          clearcoat: finish === 'glossy' ? 0.7 : 0.0,
          clearcoatRoughness: 0.1,
          envMapIntensity: finish === 'glossy' ? 1.2 : 0.75,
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

  if (options.cameraAngle === 'current' && options.currentCameraPose) {
    camera.position.set(...options.currentCameraPose.pos);
    const target = new THREE.Vector3(...options.currentCameraPose.target);
    const curDist = Math.max(0.05, camera.position.distanceTo(target));
    camera.near = Math.max(0.001, curDist / 200);
    camera.far = Math.max(200, curDist * 50);
    camera.lookAt(target);
  } else {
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
  }
  camera.updateProjectionMatrix();

  renderer.render(scene, camera);

  const contrast = options.contrast ?? 1;
  const saturation = options.saturation ?? 1;
  const warmth = options.warmth ?? 0;
  let dataUrl: string;

  if (contrast !== 1 || saturation !== 1 || warmth !== 0) {
    const postCanvas = document.createElement('canvas');
    postCanvas.width = width;
    postCanvas.height = height;
    const ctx = postCanvas.getContext('2d');
    if (ctx) {
      const sepiaPct = warmth > 0 ? Math.min(35, Math.round(warmth * 35)) : 0;
      const hueDeg = warmth < 0 ? Math.round(warmth * 18) : 0;
      ctx.filter = `contrast(${contrast}) saturate(${saturation}) sepia(${sepiaPct}%) hue-rotate(${hueDeg}deg)`;
      ctx.drawImage(renderer.domElement, 0, 0);
      dataUrl = postCanvas.toDataURL('image/png');
    } else {
      dataUrl = renderer.domElement.toDataURL('image/png');
    }
  } else {
    dataUrl = renderer.domElement.toDataURL('image/png');
  }

  for (const item of disposables) {
    item.dispose();
  }
  renderer.dispose();

  return dataUrl;
}

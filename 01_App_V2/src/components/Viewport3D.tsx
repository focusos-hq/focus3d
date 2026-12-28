import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { syncArtworkOverlays } from '../assets/artworkOverlay';
import {
  buildCookieContentsInstancedMesh,
  updateCookieContentsInstancedMesh,
} from '../scene/cookieContents';
import type { AssetStore } from '../assets/assetStore';
import type {
  FloorSpec,
  LightingStudioSpec,
  SceneBackgroundSpec,
  SceneObject,
  Vec3,
  WorkspaceKind,
} from '../types/scene';
import { ATMOSPHERE_MOODS } from '../scene/packagingPresets';

export type GizmoMode = 'select' | 'translate' | 'rotate' | 'scale';
export type CameraPreset = 'top' | 'front' | 'back' | 'left' | 'right' | 'iso';

export interface CameraPose {
  pos: [number, number, number];
  target: [number, number, number];
}

export interface Viewport3DHandle {
  viewBack: () => void;
  viewForward: () => void;
  resetView: () => void;
  zoom: (factor: number) => void;
  setPreset: (preset: CameraPreset) => void;
  toggleProjection: () => void;
  getCameraPose: () => CameraPose | null;
  setCameraPose: (pose: CameraPose) => void;
  captureCleanPng: () => string | null;
}

interface TransformPatch {
  position: Vec3;
  rotation: Vec3;
  scale: Vec3;
}

interface Viewport3DProps {
  workspace?: WorkspaceKind;
  floor: FloorSpec;
  objects: SceneObject[];
  selectedId: string | null;
  selectedIds?: string[];
  gizmoMode: GizmoMode;
  boxSelectMode?: boolean;
  snapEnabled: boolean;
  gridVisible?: boolean;
  floorVisible?: boolean;
  artworkGuideVisible?: boolean;
  guideOpacity?: number;
  forceGuideOverArtwork?: boolean;
  cleanPreview?: boolean;
  cameraFov?: number;
  lighting?: LightingStudioSpec;
  background?: SceneBackgroundSpec;
  focusRequest: { targetId: string | 'all'; seq: number } | null;
  assetStore: AssetStore;
  assetVersion: number;
  onSelect: (id: string | null, additive?: boolean) => void;
  onSelectMany?: (ids: string[], additive?: boolean) => void;
  onArtworkSlotClick?: (id: string, slot: 'body' | 'lid') => void;
  onObjectContextMenu?: (id: string, clientX: number, clientY: number) => void;
  onFocusObject?: (id: string) => void;
  onTransformChange: (id: string, patch: TransformPatch) => void;
  onTransformStart?: () => void;
  onTransformEnd?: () => void;
  onCameraHistoryChange?: (canBack: boolean, canForward: boolean, isOrtho: boolean) => void;
  onAssetError?: (message: string) => void;
}

function createGeometry(kind: SceneObject['kind']): THREE.BufferGeometry {
  switch (kind) {
    case 'cylinder':
      return new THREE.CylinderGeometry(0.5, 0.5, 1, 32);
    case 'sphere':
      return new THREE.SphereGeometry(0.5, 32, 24);
    case 'torus':
      return new THREE.TorusGeometry(0.42, 0.08, 20, 48);
    case 'plane':
      return new THREE.BoxGeometry(1, 1, 0.06);
    case 'model':
    case 'box':
    default:
      return new THREE.BoxGeometry(1, 1, 1);
  }
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => {
        const std = m as THREE.MeshStandardMaterial;
        std.map?.dispose();
        m.dispose();
      });
    } else if (mat) {
      const std = mat as THREE.MeshStandardMaterial;
      std.map?.dispose();
      mat.dispose();
    }
  });
}

function findObjectId(obj: THREE.Object3D | null): string | null {
  let curr: THREE.Object3D | null = obj;
  while (curr) {
    if (typeof curr.userData.objectId === 'string') {
      return curr.userData.objectId;
    }
    curr = curr.parent;
  }
  return null;
}

export const Viewport3D = forwardRef<Viewport3DHandle, Viewport3DProps>(function Viewport3D(
  {
    workspace = 'booth',
    floor,
    objects,
    selectedId,
    selectedIds = [],
    gizmoMode,
    boxSelectMode = false,
    snapEnabled,
    gridVisible = true,
    floorVisible = true,
    artworkGuideVisible = false,
    guideOpacity = 0.4,
    forceGuideOverArtwork = false,
    cleanPreview = false,
    cameraFov = 45,
    lighting,
    background,
    focusRequest,
    assetStore,
    assetVersion,
    onSelect,
    onSelectMany,
    onArtworkSlotClick,
    onObjectContextMenu,
    onFocusObject,
    onTransformChange,
    onTransformStart,
    onTransformEnd,
    onCameraHistoryChange,
    onAssetError,
  },
  ref,
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const perspCameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const orthoCameraRef = useRef<THREE.OrthographicCamera | null>(null);
  const activeCameraRef = useRef<THREE.PerspectiveCamera | THREE.OrthographicCamera | null>(null);
  const isOrthoRef = useRef(false);
  const controlsRef = useRef<OrbitControls | null>(null);
  const transformRef = useRef<TransformControls | null>(null);
  const objectMapRef = useRef<Map<string, THREE.Object3D>>(new Map());
  const floorMeshRef = useRef<THREE.Mesh | null>(null);
  const gridRef = useRef<THREE.GridHelper | null>(null);
  const ambientLightRef = useRef<THREE.AmbientLight | null>(null);
  const keyLightRef = useRef<THREE.DirectionalLight | null>(null);
  const fillLightRef = useRef<THREE.DirectionalLight | null>(null);
  const rimLightRef = useRef<THREE.DirectionalLight | null>(null);
  const selectionBoxRef = useRef<THREE.BoxHelper | null>(null);
  const multiBoxHelpersRef = useRef<THREE.BoxHelper[]>([]);
  const [marqueeRect, setMarqueeRect] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
  } | null>(null);
  const boxSelectModeRef = useRef(boxSelectMode);
  boxSelectModeRef.current = boxSelectMode;
  const onSelectManyRef = useRef(onSelectMany);
  onSelectManyRef.current = onSelectMany;
  const isGizmoDraggingRef = useRef(false);
  const pendingFocusIdRef = useRef<string | null>(null);
  const camPastRef = useRef<CameraPose[]>([]);
  const camFutureRef = useRef<CameraPose[]>([]);
  const isRestoringCamRef = useRef(false);
  const cameraAnimRef = useRef<{
    startPos: THREE.Vector3;
    endPos: THREE.Vector3;
    startTarget: THREE.Vector3;
    endTarget: THREE.Vector3;
    startTime: number;
    duration: number;
  } | null>(null);
  const gltfLoaderRef = useRef<GLTFLoader>(new GLTFLoader());
  const textureLoaderRef = useRef<THREE.TextureLoader>(new THREE.TextureLoader());

  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const onArtworkSlotClickRef = useRef(onArtworkSlotClick);
  onArtworkSlotClickRef.current = onArtworkSlotClick;
  const onObjectContextMenuRef = useRef(onObjectContextMenu);
  onObjectContextMenuRef.current = onObjectContextMenu;
  const onFocusRef = useRef(onFocusObject);
  onFocusRef.current = onFocusObject;
  const onTransformRef = useRef(onTransformChange);
  onTransformRef.current = onTransformChange;
  const onTransformStartRef = useRef(onTransformStart);
  onTransformStartRef.current = onTransformStart;
  const onTransformEndRef = useRef(onTransformEnd);
  onTransformEndRef.current = onTransformEnd;
  const onCamHistoryRef = useRef(onCameraHistoryChange);
  onCamHistoryRef.current = onCameraHistoryChange;
  const onAssetErrorRef = useRef(onAssetError);
  onAssetErrorRef.current = onAssetError;

  const notifyCamState = () => {
    onCamHistoryRef.current?.(
      camPastRef.current.length > 0,
      camFutureRef.current.length > 0,
      isOrthoRef.current,
    );
  };

  const getCurrentPose = (): CameraPose | null => {
    const cam = activeCameraRef.current;
    const controls = controlsRef.current;
    if (!cam || !controls) return null;
    return {
      pos: [cam.position.x, cam.position.y, cam.position.z],
      target: [controls.target.x, controls.target.y, controls.target.z],
    };
  };

  const pushCameraHistory = () => {
    if (isRestoringCamRef.current) return;
    const pose = getCurrentPose();
    if (!pose) return;
    const prev = camPastRef.current[camPastRef.current.length - 1];
    if (
      prev &&
      Math.hypot(prev.pos[0] - pose.pos[0], prev.pos[1] - pose.pos[1], prev.pos[2] - pose.pos[2]) < 1e-4 &&
      Math.hypot(prev.target[0] - pose.target[0], prev.target[1] - pose.target[1], prev.target[2] - pose.target[2]) < 1e-4
    ) {
      return;
    }
    camPastRef.current = [...camPastRef.current.slice(-29), pose];
    camFutureRef.current = [];
    notifyCamState();
  };

  const animateToPose = (endPos: THREE.Vector3, endTarget: THREE.Vector3) => {
    const camera = activeCameraRef.current;
    const controls = controlsRef.current;
    const persp = perspCameraRef.current;
    const ortho = orthoCameraRef.current;
    if (!camera || !controls) return;

    const dist = Math.max(0.05, endPos.distanceTo(endTarget));
    if (persp) {
      persp.near = Math.max(0.001, Math.min(0.1, dist / 200));
      persp.far = Math.max(200, dist * 50);
      persp.updateProjectionMatrix();
    }
    if (ortho && containerRef.current) {
      const aspect = (containerRef.current.clientWidth || 800) / (containerRef.current.clientHeight || 600);
      const halfH = dist * Math.tan(THREE.MathUtils.degToRad(45) / 2);
      ortho.left = -halfH * aspect;
      ortho.right = halfH * aspect;
      ortho.top = halfH;
      ortho.bottom = -halfH;
      ortho.near = Math.max(0.001, Math.min(0.1, dist / 200));
      ortho.far = Math.max(200, dist * 50);
      ortho.updateProjectionMatrix();
    }

    cameraAnimRef.current = {
      startPos: camera.position.clone(),
      endPos,
      startTarget: controls.target.clone(),
      endTarget,
      startTime: performance.now(),
      duration: 240,
    };
  };

  const frameBox = (box: THREE.Box3, customDir?: THREE.Vector3) => {
    const camera = activeCameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls || box.isEmpty()) return;

    pushCameraHistory();
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z, 0.02);
    const fovRad = THREE.MathUtils.degToRad(45);
    const dist = Math.max(0.08, (maxDim / 2 / Math.tan(fovRad / 2)) * 1.65);

    const dir = customDir ? customDir.clone() : camera.position.clone().sub(controls.target);
    if (dir.lengthSq() < 1e-6) {
      dir.set(0.65, 0.5, 0.8);
    }
    dir.normalize();

    const endPos = center.clone().addScaledVector(dir, dist);
    animateToPose(endPos, center);
  };

  const frameTarget = (targetId: string | 'all') => {
    if (targetId === 'all') {
      const allBox = new THREE.Box3();
      if (floorMeshRef.current) {
        allBox.expandByObject(floorMeshRef.current);
      }
      for (const obj3d of objectMapRef.current.values()) {
        if (obj3d.visible) {
          allBox.expandByObject(obj3d);
        }
      }
      if (!allBox.isEmpty()) {
        pendingFocusIdRef.current = null;
        frameBox(allBox);
      }
      return;
    }

    const obj3d = objectMapRef.current.get(targetId);
    if (!obj3d || !obj3d.visible) {
      pendingFocusIdRef.current = null;
      return;
    }

    if (obj3d.userData.isLoadingModel) {
      pendingFocusIdRef.current = targetId;
      return;
    }

    const box = new THREE.Box3().setFromObject(obj3d);
    if (box.isEmpty()) {
      pendingFocusIdRef.current = targetId;
      return;
    }
    pendingFocusIdRef.current = null;
    frameBox(box);
  };

  useImperativeHandle(ref, () => ({
    viewBack: () => {
      const prev = camPastRef.current[camPastRef.current.length - 1];
      const curr = getCurrentPose();
      if (!prev || !curr) return;
      camPastRef.current = camPastRef.current.slice(0, -1);
      camFutureRef.current = [curr, ...camFutureRef.current.slice(0, 29)];
      isRestoringCamRef.current = true;
      animateToPose(new THREE.Vector3(...prev.pos), new THREE.Vector3(...prev.target));
      window.setTimeout(() => { isRestoringCamRef.current = false; }, 260);
      notifyCamState();
    },
    viewForward: () => {
      const next = camFutureRef.current[0];
      const curr = getCurrentPose();
      if (!next || !curr) return;
      camFutureRef.current = camFutureRef.current.slice(1);
      camPastRef.current = [...camPastRef.current.slice(-29), curr];
      isRestoringCamRef.current = true;
      animateToPose(new THREE.Vector3(...next.pos), new THREE.Vector3(...next.target));
      window.setTimeout(() => { isRestoringCamRef.current = false; }, 260);
      notifyCamState();
    },
    resetView: () => {
      const allBox = new THREE.Box3();
      if (floorMeshRef.current) allBox.expandByObject(floorMeshRef.current);
      for (const obj3d of objectMapRef.current.values()) {
        if (obj3d.visible) allBox.expandByObject(obj3d);
      }
      if (!allBox.isEmpty()) {
        frameBox(allBox, new THREE.Vector3(0.65, 0.5, 0.8));
      }
    },
    zoom: (factor: number) => {
      const cam = activeCameraRef.current;
      const controls = controlsRef.current;
      if (!cam || !controls) return;
      pushCameraHistory();
      const offset = cam.position.clone().sub(controls.target).multiplyScalar(factor);
      if (offset.length() < 0.04) offset.setLength(0.04);
      animateToPose(controls.target.clone().add(offset), controls.target.clone());
    },
    setPreset: (preset: CameraPreset) => {
      const dirs: Record<CameraPreset, THREE.Vector3> = {
        top: new THREE.Vector3(0, 1, 0.001),
        front: new THREE.Vector3(0, 0.15, 1),
        back: new THREE.Vector3(0, 0.15, -1),
        left: new THREE.Vector3(-1, 0.15, 0),
        right: new THREE.Vector3(1, 0.15, 0),
        iso: new THREE.Vector3(0.65, 0.5, 0.8),
      };
      const allBox = new THREE.Box3();
      if (floorMeshRef.current) allBox.expandByObject(floorMeshRef.current);
      for (const obj3d of objectMapRef.current.values()) {
        if (obj3d.visible) allBox.expandByObject(obj3d);
      }
      if (!allBox.isEmpty()) {
        frameBox(allBox, dirs[preset]);
      }
    },
    toggleProjection: () => {
      const persp = perspCameraRef.current;
      const ortho = orthoCameraRef.current;
      const controls = controlsRef.current;
      const transform = transformRef.current;
      if (!persp || !ortho || !controls || !transform) return;

      const current = activeCameraRef.current ?? persp;
      const dist = Math.max(0.05, current.position.distanceTo(controls.target));
      const nextOrtho = !isOrthoRef.current;
      const nextCam = nextOrtho ? ortho : persp;

      nextCam.position.copy(current.position);
      nextCam.quaternion.copy(current.quaternion);
      if (nextOrtho && containerRef.current) {
        const aspect = (containerRef.current.clientWidth || 800) / (containerRef.current.clientHeight || 600);
        const halfH = dist * Math.tan(THREE.MathUtils.degToRad(45) / 2);
        ortho.left = -halfH * aspect;
        ortho.right = halfH * aspect;
        ortho.top = halfH;
        ortho.bottom = -halfH;
        ortho.near = Math.max(0.001, Math.min(0.1, dist / 200));
        ortho.far = Math.max(200, dist * 50);
        ortho.updateProjectionMatrix();
      }
      activeCameraRef.current = nextCam;
      isOrthoRef.current = nextOrtho;
      controls.object = nextCam;
      transform.camera = nextCam;
      controls.update();
      notifyCamState();
    },
    getCameraPose: () => {
      const cam = activeCameraRef.current;
      const controls = controlsRef.current;
      if (!cam || !controls) return null;
      return {
        pos: [cam.position.x, cam.position.y, cam.position.z],
        target: [controls.target.x, controls.target.y, controls.target.z],
      };
    },
    setCameraPose: (pose: CameraPose) => {
      const cam = activeCameraRef.current;
      const controls = controlsRef.current;
      if (!cam || !controls) return;
      cameraAnimRef.current = {
        startPos: cam.position.clone(),
        endPos: new THREE.Vector3(...pose.pos),
        startTarget: controls.target.clone(),
        endTarget: new THREE.Vector3(...pose.target),
        startTime: performance.now(),
        duration: 280,
      };
    },
    captureCleanPng: () => {
      const renderer = rendererRef.current;
      const scene = sceneRef.current;
      const cam = activeCameraRef.current;
      if (!renderer || !scene || !cam) return null;
      const prevBoxVis = selectionBoxRef.current?.visible ?? false;
      const prevGridVis = gridRef.current?.visible ?? false;
      const prevTransformVis = transformRef.current?.visible ?? false;
      if (selectionBoxRef.current) selectionBoxRef.current.visible = false;
      if (gridRef.current) gridRef.current.visible = false;
      if (transformRef.current) transformRef.current.visible = false;
      const hiddenGuides: THREE.Object3D[] = [];
      scene.traverse((child) => {
        if (child.userData?.isArtworkGuide && child.visible) {
          child.visible = false;
          hiddenGuides.push(child);
        }
      });
      renderer.render(scene, cam);
      const dataUrl = renderer.domElement.toDataURL('image/png');
      for (const g of hiddenGuides) g.visible = true;
      if (selectionBoxRef.current) selectionBoxRef.current.visible = prevBoxVis;
      if (gridRef.current) gridRef.current.visible = prevGridVis;
      if (transformRef.current) transformRef.current.visible = prevTransformVis;
      renderer.render(scene, cam);
      return dataUrl;
    },
  }));

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 600;
    const aspect = width / height;
    const camera = new THREE.PerspectiveCamera(45, aspect, 0.01, 500);
    camera.position.set(5, 4.2, 6);
    perspCameraRef.current = camera;

    const ortho = new THREE.OrthographicCamera(-5 * aspect, 5 * aspect, 5, -5, 0.01, 500);
    ortho.position.copy(camera.position);
    orthoCameraRef.current = ortho;
    activeCameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.target.set(0, 0.8, 0);
    controlsRef.current = controls;
    const cancelCamAnim = () => {
      cameraAnimRef.current = null;
      pushCameraHistory();
    };
    controls.addEventListener('start', cancelCamAnim);

    const transform = new TransformControls(camera, renderer.domElement);
    transform.setSize(0.85);
    scene.add(transform);
    transformRef.current = transform;

    const handleDraggingChanged = (event: THREE.Event) => {
      const dragging = Boolean((event as unknown as { value: boolean }).value);
      isGizmoDraggingRef.current = dragging;
      controls.enabled = !dragging;
      if (dragging) {
        onTransformStartRef.current?.();
      } else {
        onTransformEndRef.current?.();
      }
    };

    const handleObjectChange = () => {
      const attached = transform.object;
      if (!attached) return;
      const objectId = attached.userData.objectId as string | undefined;
      if (!objectId) return;
      onTransformRef.current(objectId, {
        position: {
          x: round2(attached.position.x),
          y: round2(attached.position.y),
          z: round2(attached.position.z),
        },
        rotation: {
          x: round2(THREE.MathUtils.radToDeg(attached.rotation.x)),
          y: round2(THREE.MathUtils.radToDeg(attached.rotation.y)),
          z: round2(THREE.MathUtils.radToDeg(attached.rotation.z)),
        },
        scale: {
          x: Math.max(0.05, round2(attached.scale.x)),
          y: Math.max(0.05, round2(attached.scale.y)),
          z: Math.max(0.05, round2(attached.scale.z)),
        },
      });
    };

    transform.addEventListener('dragging-changed', handleDraggingChanged);
    transform.addEventListener('objectChange', handleObjectChange);

    const ambient = new THREE.AmbientLight(0xffffff, 0.85);
    scene.add(ambient);
    ambientLightRef.current = ambient;

    const dirLight = new THREE.DirectionalLight(0xffffff, 1.05);
    dirLight.position.set(6, 10, 7);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(2048, 2048);
    scene.add(dirLight);
    keyLightRef.current = dirLight;

    const fillLight = new THREE.DirectionalLight(0xf1f5f9, 0.4);
    fillLight.position.set(-5, 6, -4);
    scene.add(fillLight);
    fillLightRef.current = fillLight;

    const rimLight = new THREE.DirectionalLight(0xe0e7ff, 0.35);
    rimLight.position.set(-4, 7, -6);
    scene.add(rimLight);
    rimLightRef.current = rimLight;

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };
    let isMarqueeDragging = false;
    let marqueeStart = { x: 0, y: 0 };

    const handlePointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
      if (e.button === 0 && !isGizmoDraggingRef.current && (boxSelectModeRef.current || e.shiftKey)) {
        const rect = renderer.domElement.getBoundingClientRect();
        isMarqueeDragging = true;
        marqueeStart = { x: e.clientX - rect.left, y: e.clientY - rect.top };
        controls.enabled = false;
        setMarqueeRect({ left: marqueeStart.x, top: marqueeStart.y, width: 0, height: 0 });
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (!isMarqueeDragging) return;
      const rect = renderer.domElement.getBoundingClientRect();
      const curX = Math.min(rect.width, Math.max(0, e.clientX - rect.left));
      const curY = Math.min(rect.height, Math.max(0, e.clientY - rect.top));
      setMarqueeRect({
        left: Math.min(marqueeStart.x, curX),
        top: Math.min(marqueeStart.y, curY),
        width: Math.abs(curX - marqueeStart.x),
        height: Math.abs(curY - marqueeStart.y),
      });
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (isMarqueeDragging) {
        isMarqueeDragging = false;
        controls.enabled = true;
        const rect = renderer.domElement.getBoundingClientRect();
        const curX = Math.min(rect.width, Math.max(0, e.clientX - rect.left));
        const curY = Math.min(rect.height, Math.max(0, e.clientY - rect.top));
        const minX = Math.min(marqueeStart.x, curX);
        const maxX = Math.max(marqueeStart.x, curX);
        const minY = Math.min(marqueeStart.y, curY);
        const maxY = Math.max(marqueeStart.y, curY);
        setMarqueeRect(null);

        if (maxX - minX > 5 || maxY - minY > 5) {
          const cam = activeCameraRef.current ?? camera;
          cam.updateMatrixWorld();
          const matched: string[] = [];
          const box = new THREE.Box3();
          const corner = new THREE.Vector3();

          for (const [objId, obj3d] of objectMapRef.current.entries()) {
            if (!obj3d.visible) continue;
            box.setFromObject(obj3d);
            if (box.isEmpty()) continue;

            let objMinX = Infinity;
            let objMaxX = -Infinity;
            let objMinY = Infinity;
            let objMaxY = -Infinity;
            let anyInFront = false;

            const xs = [box.min.x, box.max.x];
            const ys = [box.min.y, box.max.y];
            const zs = [box.min.z, box.max.z];
            for (const x of xs) {
              for (const y of ys) {
                for (const z of zs) {
                  corner.set(x, y, z).project(cam);
                  if (corner.z <= 1) anyInFront = true;
                  const sx = ((corner.x + 1) / 2) * rect.width;
                  const sy = ((-corner.y + 1) / 2) * rect.height;
                  objMinX = Math.min(objMinX, sx);
                  objMaxX = Math.max(objMaxX, sx);
                  objMinY = Math.min(objMinY, sy);
                  objMaxY = Math.max(objMaxY, sy);
                }
              }
            }

            if (anyInFront && objMaxX >= minX && objMinX <= maxX && objMaxY >= minY && objMinY <= maxY) {
              matched.push(objId);
            }
          }
          onSelectManyRef.current?.(matched, e.shiftKey);
          return;
        }
      }

      if (e.button !== 0 || isGizmoDraggingRef.current) return;
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > 5) return;

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      const cam = activeCameraRef.current ?? camera;
      raycaster.setFromCamera(pointer, cam);

      const roots = Array.from(objectMapRef.current.values()).filter((o) => o.visible);
      const hits = raycaster.intersectObjects(roots, true);
      if (hits.length > 0) {
        const hitId = findObjectId(hits[0].object);
        onSelectRef.current(hitId, e.shiftKey);
      } else if (!e.shiftKey) {
        onSelectRef.current(null, false);
      }
    };

    const handleDoubleClick = (e: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      const cam = activeCameraRef.current ?? camera;
      raycaster.setFromCamera(pointer, cam);

      const roots = Array.from(objectMapRef.current.values()).filter((o) => o.visible);
      const hits = raycaster.intersectObjects(roots, true);
      if (hits.length > 0) {
        const hitId = findObjectId(hits[0].object);
        if (hitId) {
          onSelectRef.current(hitId, false);
          const slot = hits[0].object.userData?.artworkSlot as 'body' | 'lid' | undefined;
          if (slot) {
            onArtworkSlotClickRef.current?.(hitId, slot);
          } else {
            onFocusRef.current?.(hitId);
          }
        }
      }
    };

    const handleContextMenu = (e: MouseEvent) => {
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > 5) return;

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      const cam = activeCameraRef.current ?? camera;
      raycaster.setFromCamera(pointer, cam);

      const roots = Array.from(objectMapRef.current.values()).filter((o) => o.visible);
      const hits = raycaster.intersectObjects(roots, true);
      if (hits.length > 0) {
        const hitId = findObjectId(hits[0].object);
        if (hitId) {
          e.preventDefault();
          onSelectRef.current(hitId, false);
          onObjectContextMenuRef.current?.(hitId, e.clientX, e.clientY);
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    renderer.domElement.addEventListener('dblclick', handleDoubleClick);
    renderer.domElement.addEventListener('contextmenu', handleContextMenu);

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      requestAnimationFrame(() => {
        const w = container.clientWidth;
        const h = container.clientHeight;
        if (w === 0 || h === 0) return;
        const a = w / h;
        camera.aspect = a;
        camera.updateProjectionMatrix();
        const dist = Math.max(0.05, ortho.position.distanceTo(controls.target));
        const halfH = dist * Math.tan(THREE.MathUtils.degToRad(45) / 2);
        ortho.left = -halfH * a;
        ortho.right = halfH * a;
        ortho.top = halfH;
        ortho.bottom = -halfH;
        ortho.updateProjectionMatrix();
        renderer.setSize(w, h);
      });
    });
    resizeObserver.observe(container);

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const cam = activeCameraRef.current ?? camera;
      const anim = cameraAnimRef.current;
      if (anim) {
        const rawT = Math.min(1, (performance.now() - anim.startTime) / anim.duration);
        const eased = 1 - Math.pow(1 - rawT, 3);
        cam.position.lerpVectors(anim.startPos, anim.endPos, eased);
        controls.target.lerpVectors(anim.startTarget, anim.endTarget, eased);
        if (rawT >= 1) {
          cameraAnimRef.current = null;
        }
      }
      controls.update();
      if (selectionBoxRef.current) {
        selectionBoxRef.current.update();
      }
      renderer.render(scene, cam);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', cancelCamAnim);
      transform.removeEventListener('dragging-changed', handleDraggingChanged);
      transform.removeEventListener('objectChange', handleObjectChange);
      transform.detach();
      transform.dispose();
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      renderer.domElement.removeEventListener('dblclick', handleDoubleClick);
      renderer.domElement.removeEventListener('contextmenu', handleContextMenu);
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      for (const obj3d of objectMapRef.current.values()) {
        disposeObject3D(obj3d);
      }
      objectMapRef.current.clear();
      transformRef.current = null;
      perspCameraRef.current = null;
      orthoCameraRef.current = null;
      activeCameraRef.current = null;
      rendererRef.current = null;
      controlsRef.current = null;
      sceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    if (floorMeshRef.current) {
      scene.remove(floorMeshRef.current);
      floorMeshRef.current.geometry.dispose();
      (floorMeshRef.current.material as THREE.Material).dispose();
    }
    if (gridRef.current) {
      scene.remove(gridRef.current);
      gridRef.current.dispose();
    }

    const floorGeo = new THREE.PlaneGeometry(floor.width, floor.depth);
    const floorMat = new THREE.ShadowMaterial({
      color: 0x0f172a,
      opacity: 0.08,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.receiveShadow = true;

    const borderGeo = new THREE.EdgesGeometry(floorGeo);
    const borderMat = new THREE.LineBasicMaterial({
      color: 0xcbd5e1,
      transparent: true,
      opacity: 0.65,
    });
    const borderLines = new THREE.LineSegments(borderGeo, borderMat);
    floorMesh.add(borderLines);
    floorMesh.visible = floorVisible && !cleanPreview;

    scene.add(floorMesh);
    floorMeshRef.current = floorMesh;

    const isPackaging = workspace === 'packaging';
    const gridSize = isPackaging
      ? Math.max(floor.width, floor.depth, 0.3)
      : Math.max(floor.width, floor.depth, 6);
    const divisions = isPackaging
      ? Math.max(10, Math.round(gridSize / 0.01))
      : Math.round(gridSize * 2);
    const grid = new THREE.GridHelper(gridSize, divisions, 0xd4dce8, 0xe8edf5);
    const gridMats = Array.isArray(grid.material) ? grid.material : [grid.material];
    gridMats.forEach((m) => {
      m.transparent = true;
      m.opacity = 0.45;
    });
    grid.position.y = isPackaging ? 0.0005 : 0.002;
    grid.visible = gridVisible && !cleanPreview;
    scene.add(grid);
    gridRef.current = grid;
  }, [workspace, floor.width, floor.depth, floor.color]);

  useEffect(() => {
    const scene = sceneRef.current;
    const transform = transformRef.current;
    if (!scene || !transform) return;

    const activeIds = new Set(objects.map((o) => o.id));
    for (const [id, obj3d] of objectMapRef.current.entries()) {
      if (!activeIds.has(id)) {
        if (transform.object === obj3d) {
          transform.detach();
        }
        scene.remove(obj3d);
        disposeObject3D(obj3d);
        objectMapRef.current.delete(id);
      }
    }

    for (const obj of objects) {
      const assetUrl = obj.assetRef ? assetStore.getObjectUrl(obj.assetRef) : undefined;
      const assetKey = `${obj.kind}:${obj.assetRef ?? ''}:${assetUrl ?? 'missing'}`;
      let obj3d = objectMapRef.current.get(obj.id);

      if (!obj3d || obj3d.userData.assetKey !== assetKey) {
        if (obj3d) {
          if (transform.object === obj3d) transform.detach();
          scene.remove(obj3d);
          disposeObject3D(obj3d);
          objectMapRef.current.delete(obj.id);
        }

        if (obj.kind === 'model') {
          const group = new THREE.Group();
          group.userData.objectId = obj.id;
          group.userData.assetKey = assetKey;

          if (assetUrl) {
            group.userData.isLoadingModel = true;
            gltfLoaderRef.current.load(
              assetUrl,
              (gltf) => {
                if (objectMapRef.current.get(obj.id) !== group) return;
                group.userData.isLoadingModel = false;
                gltf.scene.traverse((child) => {
                  const m = child as THREE.Mesh;
                  if (m.isMesh) {
                    m.castShadow = true;
                    m.receiveShadow = true;
                  }
                });
                group.add(gltf.scene);
                if (pendingFocusIdRef.current === obj.id) {
                  frameTarget(obj.id);
                }
              },
              undefined,
              () => {
                group.userData.isLoadingModel = false;
                if (pendingFocusIdRef.current === obj.id) {
                  pendingFocusIdRef.current = null;
                }
                onAssetErrorRef.current?.(`โหลดโมเดล GLB "${obj.name}" ไม่สำเร็จ`);
              },
            );
          } else {
            const placeholder = new THREE.Mesh(
              new THREE.BoxGeometry(1, 1, 1),
              new THREE.MeshBasicMaterial({ color: '#d97706', wireframe: true }),
            );
            group.add(placeholder);
          }

          scene.add(group);
          objectMapRef.current.set(obj.id, group);
          obj3d = group;
        } else {
          const geo = createGeometry(obj.kind);
          const mat = new THREE.MeshStandardMaterial({
            color: assetUrl ? '#ffffff' : obj.color,
            roughness: 0.55,
            metalness: 0.08,
          });
          if (assetUrl) {
            textureLoaderRef.current.load(
              assetUrl,
              (tex) => {
                if (objectMapRef.current.get(obj.id) !== mesh) {
                  tex.dispose();
                  return;
                }
                tex.colorSpace = THREE.SRGBColorSpace;
                mat.map = tex;
                mat.color.set('#ffffff');
                mat.needsUpdate = true;
              },
              undefined,
              () => {
                onAssetErrorRef.current?.(`โหลดรูปภาพ "${obj.name}" ไม่สำเร็จ`);
              },
            );
          }
          const mesh = new THREE.Mesh(geo, mat);
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          mesh.userData.objectId = obj.id;
          mesh.userData.assetKey = assetKey;
          scene.add(mesh);
          objectMapRef.current.set(obj.id, mesh);
          obj3d = mesh;
        }
      }

      obj3d.visible = obj.visible !== false;

      if (!isGizmoDraggingRef.current) {
        obj3d.position.set(obj.position.x, obj.position.y, obj.position.z);
        obj3d.rotation.set(
          THREE.MathUtils.degToRad(obj.rotation.x),
          THREE.MathUtils.degToRad(obj.rotation.y),
          THREE.MathUtils.degToRad(obj.rotation.z),
        );
        obj3d.scale.set(obj.scale.x, obj.scale.y, obj.scale.z);
      }

      if (obj.kind !== 'model' && obj3d instanceof THREE.Mesh) {
        const mat = obj3d.material as THREE.MeshStandardMaterial;
        if (obj.contents) {
          mat.transparent = true;
          mat.opacity = 0;
          mat.depthWrite = false;
          mat.needsUpdate = true;
          obj3d.castShadow = false;
          obj3d.receiveShadow = false;
          let cookieMesh = obj3d.children.find((c) => c.name === '__cookie_contents') as
            | THREE.InstancedMesh
            | undefined;
          if (!cookieMesh) {
            cookieMesh = buildCookieContentsInstancedMesh(obj.contents);
            obj3d.add(cookieMesh);
          } else {
            updateCookieContentsInstancedMesh(cookieMesh, obj.contents);
          }
        } else {
          if (!assetUrl) {
            mat.color.set(obj.color);
          }
          const finish = obj.finish ?? 'matte';
          if (finish === 'clear') {
            mat.transparent = true;
            mat.opacity = 0.34;
            mat.roughness = 0.12;
            mat.metalness = 0.05;
            mat.depthWrite = false;
          } else if (finish === 'glossy') {
            mat.transparent = false;
            mat.opacity = 1;
            mat.roughness = 0.18;
            mat.metalness = 0.12;
            mat.depthWrite = true;
          } else {
            mat.transparent = false;
            mat.opacity = 1;
            mat.roughness = 0.68;
            mat.metalness = 0.05;
            mat.depthWrite = true;
          }
          mat.needsUpdate = true;
          syncArtworkOverlays(obj3d, obj, assetStore, textureLoaderRef.current, {
            showGuide: artworkGuideVisible,
            guideOpacity,
            forceGuideOverArtwork,
            cleanPreview,
          });
        }
      }
    }

    if (selectionBoxRef.current) {
      scene.remove(selectionBoxRef.current);
      selectionBoxRef.current.dispose();
      selectionBoxRef.current = null;
    }
    for (const h of multiBoxHelpersRef.current) {
      scene.remove(h);
      h.dispose();
    }
    multiBoxHelpersRef.current = [];

    if (!cleanPreview && selectedIds.length > 1) {
      for (const sid of selectedIds) {
        if (sid === selectedId) continue;
        const mTarget = objectMapRef.current.get(sid);
        const mObj = objects.find((o) => o.id === sid);
        if (mTarget && mObj && mObj.visible !== false) {
          const mHelper = new THREE.BoxHelper(mTarget, 0x6353f1);
          scene.add(mHelper);
          multiBoxHelpersRef.current.push(mHelper);
        }
      }
    }

    const selectedObj = selectedId ? objects.find((o) => o.id === selectedId) : undefined;
    const target = selectedId ? objectMapRef.current.get(selectedId) : undefined;
    const snapStep = workspace === 'packaging' ? 0.005 : 0.25;
    transform.setTranslationSnap(snapEnabled ? snapStep : null);
    transform.setRotationSnap(snapEnabled ? THREE.MathUtils.degToRad(15) : null);

    if (target && selectedObj && selectedObj.visible !== false && !cleanPreview) {
      const isLocked = Boolean(selectedObj.locked);
      const helper = new THREE.BoxHelper(target, isLocked ? 0x94a3b8 : 0x2563eb);
      scene.add(helper);
      selectionBoxRef.current = helper;

      if (gizmoMode === 'select' || isLocked) {
        transform.detach();
      } else {
        transform.setMode(gizmoMode);
        transform.attach(target);
      }
    } else {
      transform.detach();
    }
  }, [objects, selectedId, selectedIds, gizmoMode, snapEnabled, cleanPreview, artworkGuideVisible, guideOpacity, forceGuideOverArtwork, assetStore, assetVersion, workspace]);

  useEffect(() => {
    if (gridRef.current) {
      gridRef.current.visible = gridVisible && !cleanPreview;
    }
    if (floorMeshRef.current) {
      floorMeshRef.current.visible = floorVisible && !cleanPreview;
    }
  }, [gridVisible, floorVisible, cleanPreview, workspace, floor.width, floor.depth]);

  useEffect(() => {
    const cam = perspCameraRef.current;
    if (!cam) return;
    cam.fov = cameraFov;
    cam.updateProjectionMatrix();
  }, [cameraFov]);

  useEffect(() => {
    const ambient = ambientLightRef.current;
    const key = keyLightRef.current;
    const fill = fillLightRef.current;
    const rim = rimLightRef.current;
    if (!ambient || !key || !fill || !rim) return;

    const isPackaging = workspace === 'packaging';
    const radius = isPackaging ? 0.9 : 9.0;

    if (!lighting) {
      ambient.intensity = 0.85;
      key.visible = true;
      key.color.set('#ffffff');
      key.intensity = 1.05;
      key.position.set(isPackaging ? 0.6 : 6, isPackaging ? 1.0 : 10, isPackaging ? 0.7 : 7);
      fill.visible = true;
      fill.intensity = 0.35;
      rim.visible = true;
      rim.intensity = 0.3;
      return;
    }

    ambient.intensity = lighting.ambientIntensity;
    key.visible = lighting.key.enabled;
    key.color.set(lighting.key.color);
    key.intensity = lighting.key.intensity;
    const kRad = THREE.MathUtils.degToRad(lighting.key.angleDeg);
    key.position.set(Math.sin(kRad) * radius, lighting.key.elevation * (isPackaging ? 1 : 9), Math.cos(kRad) * radius);
    key.shadow.radius = lighting.shadowSoftness;

    fill.visible = lighting.fill.enabled;
    fill.color.set(lighting.fill.color);
    fill.intensity = lighting.fill.intensity;
    const fRad = THREE.MathUtils.degToRad(lighting.fill.angleDeg);
    fill.position.set(Math.sin(fRad) * radius, lighting.fill.elevation * (isPackaging ? 1 : 9), Math.cos(fRad) * radius);

    rim.visible = lighting.rim.enabled;
    rim.color.set(lighting.rim.color);
    rim.intensity = lighting.rim.intensity;
    const rRad = THREE.MathUtils.degToRad(lighting.rim.angleDeg);
    rim.position.set(Math.sin(rRad) * radius, lighting.rim.elevation * (isPackaging ? 1 : 9), Math.cos(rRad) * radius);
  }, [lighting, workspace]);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (!background || background.backdropMode === 'transparent') {
      if (scene.background instanceof THREE.Texture) scene.background.dispose();
      scene.background = null;
      return;
    }
    if (background.backdropMode === 'solid') {
      if (scene.background instanceof THREE.Texture) scene.background.dispose();
      scene.background = new THREE.Color(background.solidColor ?? '#f8fafc');
      return;
    }
    if (background.backdropMode === 'image' && background.imageAssetRef) {
      const url = assetStore.getObjectUrl(background.imageAssetRef);
      if (url) {
        textureLoaderRef.current.load(url, (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          if (scene.background instanceof THREE.Texture) scene.background.dispose();
          scene.background = tex;
        });
        return;
      }
    }
    // Mood or Gradient backdrop
    const moodCfg = ATMOSPHERE_MOODS[background.mood ?? 'clean-white'];
    const top =
      background.backdropMode === 'gradient'
        ? (background.gradientTop ?? '#ffffff')
        : moodCfg.bgTop;
    const bottom =
      background.backdropMode === 'gradient'
        ? (background.gradientBottom ?? '#e2e8f0')
        : moodCfg.bgBottom;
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
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    if (scene.background instanceof THREE.Texture) scene.background.dispose();
    scene.background = tex;
  }, [background, assetStore, assetVersion]);

  useEffect(() => {
    if (!focusRequest) return;
    frameTarget(focusRequest.targetId);
  }, [focusRequest]);

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <div ref={containerRef} className="viewport-canvas" />
      {marqueeRect && <div className="marquee-box" style={marqueeRect} />}
    </div>
  );
});

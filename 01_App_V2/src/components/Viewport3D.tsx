import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { syncArtworkOverlays } from '../assets/artworkOverlay';
import type { AssetStore } from '../assets/assetStore';
import type { FloorSpec, SceneObject, Vec3, WorkspaceKind } from '../types/scene';

export type GizmoMode = 'select' | 'translate' | 'rotate' | 'scale';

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
  gizmoMode: GizmoMode;
  snapEnabled: boolean;
  focusRequest: { targetId: string | 'all'; seq: number } | null;
  assetStore: AssetStore;
  assetVersion: number;
  onSelect: (id: string | null, additive?: boolean) => void;
  onFocusObject?: (id: string) => void;
  onTransformChange: (id: string, patch: TransformPatch) => void;
  onAssetError?: (message: string) => void;
}

function createGeometry(kind: SceneObject['kind']): THREE.BufferGeometry {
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

export function Viewport3D({
  workspace = 'booth',
  floor,
  objects,
  selectedId,
  gizmoMode,
  snapEnabled,
  focusRequest,
  assetStore,
  assetVersion,
  onSelect,
  onFocusObject,
  onTransformChange,
  onAssetError,
}: Viewport3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const transformRef = useRef<TransformControls | null>(null);
  const objectMapRef = useRef<Map<string, THREE.Object3D>>(new Map());
  const floorMeshRef = useRef<THREE.Mesh | null>(null);
  const gridRef = useRef<THREE.GridHelper | null>(null);
  const selectionBoxRef = useRef<THREE.BoxHelper | null>(null);
  const isGizmoDraggingRef = useRef(false);
  const pendingFocusIdRef = useRef<string | null>(null);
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
  const onFocusRef = useRef(onFocusObject);
  onFocusRef.current = onFocusObject;
  const onTransformRef = useRef(onTransformChange);
  onTransformRef.current = onTransformChange;
  const onAssetErrorRef = useRef(onAssetError);
  onAssetErrorRef.current = onAssetError;

  const frameBox = (box: THREE.Box3) => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls || box.isEmpty()) return;

    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z, 0.02);
    const fovRad = THREE.MathUtils.degToRad(camera.fov);
    const dist = Math.max(0.08, (maxDim / 2 / Math.tan(fovRad / 2)) * 1.65);

    const dir = camera.position.clone().sub(controls.target);
    if (dir.lengthSq() < 1e-6) {
      dir.set(0.65, 0.5, 0.8);
    }
    dir.normalize();

    const endPos = center.clone().addScaledVector(dir, dist);
    camera.near = Math.max(0.001, Math.min(0.1, dist / 200));
    camera.far = Math.max(200, dist * 50);
    camera.updateProjectionMatrix();

    cameraAnimRef.current = {
      startPos: camera.position.clone(),
      endPos,
      startTarget: controls.target.clone(),
      endTarget: center,
      startTime: performance.now(),
      duration: 260,
    };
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

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#f1f5f9');
    sceneRef.current = scene;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 600;
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.01, 500);
    camera.position.set(5, 4.2, 6);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.target.set(0, 0.8, 0);
    controlsRef.current = controls;
    const cancelCamAnim = () => {
      cameraAnimRef.current = null;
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

    const dirLight = new THREE.DirectionalLight(0xffffff, 1.05);
    dirLight.position.set(6, 10, 7);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(2048, 2048);
    scene.add(dirLight);

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const handlePointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (isGizmoDraggingRef.current) return;
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > 5) return;

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const roots = Array.from(objectMapRef.current.values()).filter((o) => o.visible);
      const hits = raycaster.intersectObjects(roots, true);
      if (hits.length > 0) {
        onSelectRef.current(findObjectId(hits[0].object), e.shiftKey);
      } else if (!e.shiftKey) {
        onSelectRef.current(null, false);
      }
    };

    const handleDoubleClick = (e: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const roots = Array.from(objectMapRef.current.values()).filter((o) => o.visible);
      const hits = raycaster.intersectObjects(roots, true);
      if (hits.length > 0) {
        const hitId = findObjectId(hits[0].object);
        if (hitId) {
          onSelectRef.current(hitId, false);
          onFocusRef.current?.(hitId);
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);
    renderer.domElement.addEventListener('dblclick', handleDoubleClick);

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      requestAnimationFrame(() => {
        const w = container.clientWidth;
        const h = container.clientHeight;
        if (w === 0 || h === 0) return;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      });
    });
    resizeObserver.observe(container);

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const anim = cameraAnimRef.current;
      if (anim) {
        const rawT = Math.min(1, (performance.now() - anim.startTime) / anim.duration);
        const eased = 1 - Math.pow(1 - rawT, 3);
        camera.position.lerpVectors(anim.startPos, anim.endPos, eased);
        controls.target.lerpVectors(anim.startTarget, anim.endTarget, eased);
        if (rawT >= 1) {
          cameraAnimRef.current = null;
        }
      }
      controls.update();
      if (selectionBoxRef.current) {
        selectionBoxRef.current.update();
      }
      renderer.render(scene, camera);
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
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      renderer.domElement.removeEventListener('dblclick', handleDoubleClick);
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
      cameraRef.current = null;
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
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.9,
      metalness: 0.02,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);
    floorMeshRef.current = floorMesh;

    const isPackaging = workspace === 'packaging';
    const gridSize = isPackaging
      ? Math.max(floor.width, floor.depth, 0.3)
      : Math.max(floor.width, floor.depth, 6);
    const divisions = isPackaging
      ? Math.max(10, Math.round(gridSize / 0.01))
      : Math.round(gridSize * 2);
    const grid = new THREE.GridHelper(gridSize, divisions, 0x94a3b8, 0xcbd5e1);
    grid.position.y = isPackaging ? 0.0005 : 0.002;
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
        syncArtworkOverlays(obj3d, obj, assetStore, textureLoaderRef.current);
      }
    }

    if (selectionBoxRef.current) {
      scene.remove(selectionBoxRef.current);
      selectionBoxRef.current.dispose();
      selectionBoxRef.current = null;
    }

    const selectedObj = selectedId ? objects.find((o) => o.id === selectedId) : undefined;
    const target = selectedId ? objectMapRef.current.get(selectedId) : undefined;
    const snapStep = workspace === 'packaging' ? 0.005 : 0.25;
    transform.setTranslationSnap(snapEnabled ? snapStep : null);
    transform.setRotationSnap(snapEnabled ? THREE.MathUtils.degToRad(15) : null);

    if (target && selectedObj && selectedObj.visible !== false) {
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
  }, [objects, selectedId, gizmoMode, snapEnabled, assetStore, assetVersion]);

  useEffect(() => {
    if (!focusRequest) return;
    frameTarget(focusRequest.targetId);
  }, [focusRequest]);

  return <div ref={containerRef} className="viewport-canvas" />;
}

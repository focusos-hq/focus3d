import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Box,
  Camera,
  Copy,
  Crosshair,
  Cylinder,
  Download,
  Eye,
  EyeOff,
  FileBox,
  Focus,
  FolderOpen,
  Grid,
  Group,
  HelpCircle,
  History,
  Image as ImageIcon,
  Layers,
  Lock,
  Magnet,
  Maximize,
  Maximize2,
  MousePointer,
  Move,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Ruler,
  Save,
  Sparkles,
  Square,
  Sun,
  Trash2,
  Undo2,
  Ungroup,
  Unlock,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { ArtworkInspector } from './assets/ArtworkInspector';
import { AssetStore, isImageAsset, isModelAsset } from './assets/assetStore';
import { EditorBreadcrumbs } from './components/editor/EditorBreadcrumbs';
import { LightingStudioPanel } from './components/editor/LightingStudioPanel';
import { RevisionModal } from './components/editor/RevisionModal';
import { ShortcutModal } from './components/editor/ShortcutModal';
import { UnsavedModal } from './components/editor/UnsavedModal';
import { ProjectHome } from './components/home/ProjectHome';
import { GoogleAuthAdapter } from './storage/google/googleAuth';
import { GoogleDriveStorageAdapter, RevisionConflict } from './storage/google/googleDriveAdapter';
import type { ProjectSummary } from './types/contracts';
import type {
  CameraPose,
  CameraPreset,
  GizmoMode,
  Viewport3DHandle,
} from './components/Viewport3D';
const Viewport3D = lazy(() =>
  import('./components/Viewport3D').then((m) => ({ default: m.Viewport3D })),
);
const Plan2DView = lazy(() =>
  import('./components/Plan2DView').then((m) => ({ default: m.Plan2DView })),
);
const ExportPanel = lazy(() =>
  import('./export/ExportPanel').then((m) => ({ default: m.ExportPanel })),
);
import { SAMPLE_BOOTH_FIXTURE } from './fixtures/sampleBooth';
import { parseSceneJson, serializeSceneJson } from './lib/schemaAdapter';
import { PartsPanel } from './parts/PartsPanel';
import {
  alignSelectedObjects,
  centerSelectedOnFloor,
  duplicateSelectedObjects,
  groupSelectedObjects,
  resetSelectedTransforms,
  toggleObjectFlag,
  ungroupSelectedObjects,
} from './scene/objectOps';
import {
  createPackagingObjects,
  createPackagingProp,
  createPackagingScenePreset,
  LIGHTING_PRESETS,
  type PackagingPresetKind,
  type PackagingPropKind,
  type PackagingScenePresetKind,
} from './scene/packagingPresets';
import {
  clearActiveDraft,
  loadActiveDraft,
  saveLocalDraft,
  type LocalDraftRecord,
} from './storage/local/draftDb';
import {
  LocalProjectStorageAdapter,
  type ProjectRevisionSnapshot,
} from './storage/localProjectStore';
import {
  COOKIE_FLAVOR_COLORS,
  type AspectRatioPreset,
  type CookieFillLevel,
  type CookieFlavorKind,
  type MaterialFinish,
  type PrimitiveKind,
  type SavedCameraView,
  type SceneObject,
  type SceneState,
} from './types/scene';

type WorkspaceMode = 'projects' | 'editor' | 'plan2d' | 'export';
type PackagingStage = 'modeling' | 'texturing' | 'lighting' | 'render';
type BoothPreset = 'stage' | 'stair' | 'counter';

interface HistoryEntry {
  scene: SceneState;
  label: string;
}

const MAX_HISTORY = 50;

function createObject(kind: PrimitiveKind, index: number): SceneObject {
  const labels: Record<PrimitiveKind, string> = {
    box: 'Box',
    cylinder: 'Pillar',
    plane: 'Panel',
    sphere: 'Sphere',
    torus: 'Torus',
    model: '3D Model',
  };
  const y = kind === 'plane' ? 1.2 : kind === 'model' ? 0 : 0.5;
  return {
    id: `${kind}-${Date.now()}-${index}`,
    name: `${labels[kind]} ${index}`,
    kind,
    position: { x: 0, y, z: 0 },
    rotation: { x: 0, y: 0, z: 0 },
    scale: kind === 'plane' ? { x: 2, y: 2.4, z: 1 } : { x: 1, y: 1, z: 1 },
    color: '#3b82f6',
  };
}

function createPresetObject(preset: BoothPreset, index: number): SceneObject {
  switch (preset) {
    case 'stage':
      return {
        id: `stage-${Date.now()}-${index}`,
        name: `Stage ${index}`,
        kind: 'box',
        position: { x: 0, y: 0.2, z: 0 },
        rotation: { x: 0, y: 0, z: 0 },
        scale: { x: 3, y: 0.4, z: 2 },
        color: '#64748b',
      };
    case 'stair':
      return {
        id: `stair-${Date.now()}-${index}`,
        name: `Stair ${index}`,
        kind: 'box',
        position: { x: 0, y: 0.15, z: 1.3 },
        rotation: { x: 0, y: 0, z: 0 },
        scale: { x: 1.4, y: 0.3, z: 0.6 },
        color: '#94a3b8',
      };
    case 'counter':
      return {
        id: `counter-${Date.now()}-${index}`,
        name: `Counter ${index}`,
        kind: 'box',
        position: { x: 0, y: 0.45, z: 0.8 },
        rotation: { x: 0, y: 0, z: 0 },
        scale: { x: 1.6, y: 0.9, z: 0.6 },
        color: '#e2e8f0',
      };
  }
}

export function App() {
  const [mode, setMode] = useState<WorkspaceMode>('editor');
  const [activeRole, setActiveRole] = useState<'owner' | 'editor' | 'viewer'>('owner');
  const isReadOnly = activeRole === 'viewer';
  const [leftTab, setLeftTab] = useState<'objects' | 'parts'>('objects');
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [gizmoMode, setGizmoMode] = useState<GizmoMode>('translate');
  const [boxSelectMode, setBoxSelectMode] = useState(false);
  const [snapEnabled, setSnapEnabled] = useState(false);
  const [focusRequest, setFocusRequest] = useState<{
    targetId: string | 'all';
    seq: number;
  } | null>(null);
  const triggerFocus = useCallback((targetId: string | 'all') => {
    setFocusRequest((prev) => ({ targetId, seq: (prev?.seq ?? 0) + 1 }));
  }, []);
  const [scene, setScene] = useState<SceneState>(SAMPLE_BOOTH_FIXTURE);
  const isPackaging = scene.workspace === 'packaging';
  const unitFactor = isPackaging ? 1000 : 1;
  const unitLabel = isPackaging ? 'mm' : 'm';
  const [past, setPast] = useState<HistoryEntry[]>([]);
  const [future, setFuture] = useState<HistoryEntry[]>([]);
  const [navHistory, setNavHistory] = useState<WorkspaceMode[]>(['editor']);
  const [navIndex, setNavIndex] = useState(0);
  const [unsavedModalOpen, setUnsavedModalOpen] = useState(false);
  const [shortcutOpen, setShortcutOpen] = useState(false);
  const [revisionModalOpen, setRevisionModalOpen] = useState(false);
  const [revisions, setRevisions] = useState<ProjectRevisionSnapshot[]>([]);
  const [contextMenu, setContextMenu] = useState<{
    objectId: string;
    x: number;
    y: number;
  } | null>(null);
  const [gridVisible, setGridVisible] = useState(true);
  const [floorVisible, setFloorVisible] = useState(true);
  const [artworkGuideVisible, setArtworkGuideVisible] = useState(true);
  const [guideOpacity, setGuideOpacity] = useState(0.4);
  const [forceGuideOverArtwork, setForceGuideOverArtwork] = useState(false);
  const [lightingPanelOpen, setLightingPanelOpen] = useState(false);
  const [packagingStage, setPackagingStage] = useState<PackagingStage>('modeling');
  const [activeArtworkSlot, setActiveArtworkSlot] = useState<{
    objectId: string;
    slot: 'body' | 'lid';
  } | null>(null);
  const quickArtworkInputRef = useRef<HTMLInputElement | null>(null);
  const pendingQuickSlotRef = useRef<{ objectId: string; slot: 'body' | 'lid' } | null>(null);
  const [cleanPreview, setCleanPreview] = useState(false);
  const [camCanBack, setCamCanBack] = useState(false);
  const [camCanForward, setCamCanForward] = useState(false);
  const [isOrtho, setIsOrtho] = useState(false);
  const [isIsolated, setIsIsolated] = useState(false);
  const isolatedSnapshotRef = useRef<Record<string, boolean> | null>(null);
  const viewportRef = useRef<Viewport3DHandle | null>(null);
  const preDragSceneRef = useRef<SceneState | null>(null);
  const preSlotDragSceneRef = useRef<SceneState | null>(null);
  const [exportCameraPose, setExportCameraPose] = useState<CameraPose | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>(
    SAMPLE_BOOTH_FIXTURE.objects[0]?.id ? [SAMPLE_BOOTH_FIXTURE.objects[0].id] : [],
  );
  const selectedId = selectedIds[selectedIds.length - 1] ?? null;
  const setSelectedId = useCallback((id: string | null, additive = false) => {
    if (!id) {
      if (!additive) setSelectedIds([]);
      return;
    }
    setSelectedIds((prev) => {
      if (!additive) return [id];
      return prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
    });
  }, []);
  const [isDirty, setIsDirty] = useState(false);
  const [localDraftSavedAt, setLocalDraftSavedAt] = useState<string | null>(null);
  const [pendingRecovery, setPendingRecovery] = useState<LocalDraftRecord | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [assetVersion, setAssetVersion] = useState(0);

  const assetStoreRef = useRef<AssetStore>(new AssetStore());
  const storageRef = useRef<LocalProjectStorageAdapter>(new LocalProjectStorageAdapter());
  const [auth] = useState(() => new GoogleAuthAdapter());
  const [cloud] = useState(() => new GoogleDriveStorageAdapter(auth, assetStoreRef.current));
  const [cloudProjects, setCloudProjects] = useState<ProjectSummary[] | null>(null);
  const [cloudRevision, setCloudRevision] = useState<number | null>(null);
  const [cloudBusy, setCloudBusy] = useState(false);
  const currentScene = useRef(scene);
  currentScene.current = scene;

  async function cloudAction(action: () => Promise<void>) {
    if (cloudBusy) return;
    setCloudBusy(true);
    setBannerError(null);
    try {
      await action();
    } catch (err) {
      if (err instanceof RevisionConflict) window.alert(err.message);
      setBannerError(err instanceof Error ? err.message : 'Google Drive error');
    } finally {
      setCloudBusy(false);
    }
  }

  async function refreshCloud() {
    if (!auth.getAccessToken()) {
      setCloudProjects(null);
      await auth.signInWithGoogle(import.meta.env.VITE_DRIVE_TEST_EMAIL);
    }
    setCloudProjects((await cloud.listProjects()).filter(p => !p.archived));
  }

  async function saveCloud(copy: boolean) {
    const expected = copy ? 0 : cloudRevision;
    if (expected === null || isReadOnly) return;
    const projectId = copy ? crypto.randomUUID() : scene.projectId;
    const name = copy ? window.prompt('ชื่อสำเนาบน Google Drive', scene.projectName)?.trim() : scene.projectName;
    if (!name) return;
    const {revision} = await cloud.saveProject({...scene, projectId, projectName:name},expected);
    if (currentScene.current === scene) {
      setScene({...scene, projectId, projectName:name, revision});
      setCloudRevision(revision);
      setPast([]);
      setFuture([]);
      setIsDirty(false);
      setLocalDraftSavedAt(null);
      setPendingRecovery(null);
      await clearActiveDraft();
    } else if (!copy && currentScene.current.projectId === projectId) {
      setCloudRevision(revision);
    }
    await refreshCloud();
  }
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const assetInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const store = assetStoreRef.current;
    void store.hydrateFromLocalDb().then((restoredCount) => {
      if (restoredCount > 0) {
        setAssetVersion((v) => v + 1);
      }
    });
    void loadActiveDraft().then((draft) => {
      if (draft && draft.isDirty) {
        setPendingRecovery(draft);
      }
    });
    return () => {
      store.disposeAll();
    };
  }, []);

  useEffect(() => {
    if (!isDirty) return;
    const timer = window.setTimeout(() => {
      void saveLocalDraft(scene, true)
        .then((savedAt) => setLocalDraftSavedAt(savedAt))
        .catch(() => {
          // keep isDirty true; do not claim saved
        });
    }, 600);
    return () => window.clearTimeout(timer);
  }, [scene, isDirty]);

  useEffect(() => {
    if (!isDirty) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  const selectedObject = useMemo(
    () => scene.objects.find((obj) => obj.id === selectedId) ?? null,
    [scene.objects, selectedId],
  );

  const missingAssetIds = useMemo(() => {
    const missing = new Set<string>();
    for (const obj of scene.objects) {
      if (obj.assetRef && !assetStoreRef.current.hasAsset(obj.assetRef)) {
        missing.add(obj.assetRef);
      }
      if (obj.artworks?.body?.assetRef && !assetStoreRef.current.hasAsset(obj.artworks.body.assetRef)) {
        missing.add(obj.artworks.body.assetRef);
      }
      if (obj.artworks?.lid?.assetRef && !assetStoreRef.current.hasAsset(obj.artworks.lid.assetRef)) {
        missing.add(obj.artworks.lid.assetRef);
      }
    }
    return Array.from(missing);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene.objects, assetVersion]);

  const navigateMode = useCallback(
    (nextMode: WorkspaceMode) => {
      if (nextMode === mode) return;
      if (nextMode === 'projects' && isDirty) {
        setUnsavedModalOpen(true);
        return;
      }
      if (nextMode === 'export') {
        setExportCameraPose(viewportRef.current?.getCameraPose() ?? null);
      }
      setMode(nextMode);
      setNavHistory((prev) => [...prev.slice(0, navIndex + 1), nextMode]);
      setNavIndex((idx) => idx + 1);
    },
    [mode, isDirty, navIndex],
  );

  const navBack = useCallback(() => {
    if (navIndex <= 0) return;
    const target = navHistory[navIndex - 1];
    if (target === 'projects' && isDirty) {
      setUnsavedModalOpen(true);
      return;
    }
    setNavIndex(navIndex - 1);
    setMode(target);
  }, [navIndex, navHistory, isDirty]);

  const navForward = useCallback(() => {
    if (navIndex >= navHistory.length - 1) return;
    const target = navHistory[navIndex + 1];
    setNavIndex(navIndex + 1);
    setMode(target);
  }, [navIndex, navHistory]);

  const commitScene = useCallback(
    (updater: (prev: SceneState) => SceneState, label = 'Edit scene') => {
      if (isReadOnly) return;
      setScene((prev) => {
        const next = updater(prev);
        if (next === prev) return prev;
        setPast((h) => [...h.slice(-(MAX_HISTORY - 1)), { scene: prev, label }]);
        setFuture([]);
        setIsDirty(true);
        return next;
      });
    },
    [isReadOnly],
  );

  const undo = useCallback(() => {
    setPast((prevPast) => {
      if (prevPast.length === 0) return prevPast;
      const entry = prevPast[prevPast.length - 1];
      setScene((curr) => {
        setFuture((f) => [{ scene: curr, label: entry.label }, ...f.slice(0, MAX_HISTORY - 1)]);
        return entry.scene;
      });
      setIsDirty(true);
      return prevPast.slice(0, -1);
    });
  }, []);

  const redo = useCallback(() => {
    setFuture((prevFuture) => {
      if (prevFuture.length === 0) return prevFuture;
      const entry = prevFuture[0];
      setScene((curr) => {
        setPast((h) => [...h.slice(-(MAX_HISTORY - 1)), { scene: curr, label: entry.label }]);
        return entry.scene;
      });
      setIsDirty(true);
      return prevFuture.slice(1);
    });
  }, []);

  const toggleIsolate = useCallback(() => {
    if (isIsolated && isolatedSnapshotRef.current) {
      const snap = isolatedSnapshotRef.current;
      isolatedSnapshotRef.current = null;
      setIsIsolated(false);
      setScene((prev) => ({
        ...prev,
        objects: prev.objects.map((o) =>
          snap[o.id] !== undefined ? { ...o, visible: snap[o.id] } : o,
        ),
      }));
      return;
    }
    if (selectedIds.length === 0) return;
    const idSet = new Set(selectedIds);
    const snap: Record<string, boolean> = {};
    for (const o of scene.objects) {
      snap[o.id] = o.visible !== false;
    }
    isolatedSnapshotRef.current = snap;
    setIsIsolated(true);
    setScene((prev) => ({
      ...prev,
      objects: prev.objects.map((o) => ({ ...o, visible: idSet.has(o.id) })),
    }));
  }, [isIsolated, selectedIds, scene.objects]);

  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setContextMenu(null);
    };
    window.addEventListener('pointerdown', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [contextMenu]);

  const handleDuplicateSelected = useCallback(() => {
    if (isReadOnly || selectedIds.length === 0) return;
    const { nextObjects, newIds } = duplicateSelectedObjects(scene.objects, selectedIds);
    if (newIds.length === 0) return;
    commitScene((prev) => ({ ...prev, objects: nextObjects }));
    setSelectedIds(newIds);
  }, [isReadOnly, selectedIds, scene.objects, commitScene]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const isMod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();
      const code = e.code;

      if (isMod && (code === 'KeyZ' || key === 'z')) {
        e.preventDefault();
        if (e.shiftKey) {
          redo();
        } else {
          undo();
        }
        return;
      }
      if (isMod && (code === 'KeyY' || key === 'y')) {
        e.preventDefault();
        redo();
        return;
      }
      if (isMod && (code === 'KeyD' || key === 'd')) {
        e.preventDefault();
        handleDuplicateSelected();
        return;
      }

      if (code === 'Escape' || key === 'escape') {
        if (shortcutOpen) setShortcutOpen(false);
        else if (unsavedModalOpen) setUnsavedModalOpen(false);
        else if (cleanPreview) setCleanPreview(false);
        else if (isIsolated) toggleIsolate();
        else setGizmoMode('select');
        return;
      }
      if (e.key === '?' || (e.shiftKey && code === 'Slash')) {
        e.preventDefault();
        setShortcutOpen((o) => !o);
        return;
      }
      if (!isMod && !e.altKey) {
        if (code === 'KeyV' || key === 'v') {
          setBoxSelectMode(false);
          setGizmoMode('select');
        }
        if (code === 'KeyB' || key === 'b') setBoxSelectMode((b) => !b);
        if (code === 'KeyW' || key === 'w') {
          setBoxSelectMode(false);
          setGizmoMode('translate');
        }
        if (code === 'KeyE' || key === 'e') {
          setBoxSelectMode(false);
          setGizmoMode('rotate');
        }
        if (code === 'KeyR' || key === 'r') {
          setBoxSelectMode(false);
          setGizmoMode('scale');
        }
        if (code === 'KeyF' || key === 'f') triggerFocus(selectedId ?? 'all');
        if (code === 'BracketLeft' || key === '[') setLeftOpen((o) => !o);
        if (code === 'BracketRight' || key === ']') setRightOpen((o) => !o);
      }
      if (
        (code === 'Delete' || code === 'Backspace' || key === 'delete' || key === 'backspace') &&
        !isReadOnly &&
        selectedIds.length > 0
      ) {
        e.preventDefault();
        deleteSelected();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    undo,
    redo,
    handleDuplicateSelected,
    selectedId,
    triggerFocus,
    shortcutOpen,
    unsavedModalOpen,
    cleanPreview,
    isIsolated,
    toggleIsolate,
    isReadOnly,
    selectedIds,
  ]);

  const addObject = (kind: PrimitiveKind) => {
    const next = createObject(kind, scene.objects.length + 1);
    commitScene((prev) => ({
      ...prev,
      objects: [...prev.objects, next],
    }));
    setSelectedId(next.id);
  };

  const addPreset = (preset: BoothPreset) => {
    const next = createPresetObject(preset, scene.objects.length + 1);
    commitScene((prev) => ({
      ...prev,
      objects: [...prev.objects, next],
    }));
    setSelectedId(next.id);
  };

  const addPackagingPreset = (preset: PackagingPresetKind) => {
    const items = createPackagingObjects(preset, scene.objects.length + 1);
    commitScene((prev) => ({
      ...prev,
      objects: [...prev.objects, ...items],
    }));
    if (items[0]) {
      setSelectedId(items[0].id);
    }
  };

  const addPackagingProp = (prop: PackagingPropKind) => {
    const item = createPackagingProp(prop, scene.objects.length + 1);
    commitScene((prev) => ({
      ...prev,
      objects: [...prev.objects, item],
    }), `Add prop ${item.name}`);
    setSelectedId(item.id);
  };

  const applyPackagingScenePreset = (preset: PackagingScenePresetKind) => {
    const items = createPackagingScenePreset(preset, scene.objects.length + 1);
    commitScene((prev) => ({
      ...prev,
      objects: [...prev.objects, ...items],
    }), `Apply scene preset ${preset}`);
    if (items[0]) setSelectedId(items[0].id);
  };

  const saveCurrentCameraView = () => {
    const pose = viewportRef.current?.getCameraPose();
    if (!pose) return;
    const count = (scene.cameraViews?.length ?? 0) + 1;
    const nextView: SavedCameraView = {
      id: `cam-${Date.now()}`,
      name: `View ${count}`,
      pos: pose.pos,
      target: pose.target,
      fov: scene.cameraFov ?? 45,
    };
    setScene((prev) => ({
      ...prev,
      cameraViews: [...(prev.cameraViews ?? []), nextView],
    }));
    setIsDirty(true);
  };

  const updateSelected = (updater: (obj: SceneObject) => SceneObject) => {
    if (!selectedId) return;
    commitScene((prev) => ({
      ...prev,
      objects: prev.objects.map((obj) => (obj.id === selectedId ? updater(obj) : obj)),
    }));
  };

  const deleteSelected = () => {
    if (selectedIds.length === 0) return;
    const lockedIds = new Set(
      scene.objects.filter((o) => selectedIds.includes(o.id) && o.locked).map((o) => o.id),
    );
    const removable = new Set(selectedIds.filter((id) => !lockedIds.has(id)));
    if (removable.size === 0) return;
    commitScene((prev) => ({
      ...prev,
      objects: prev.objects.filter((obj) => !removable.has(obj.id)),
    }));
    setSelectedIds([]);
  };

  const updateFloorSize = (axis: 'width' | 'depth', rawValue: string) => {
    const parsed = Number(rawValue);
    if (!Number.isFinite(parsed)) return;
    const meters = parsed / unitFactor;
    const clamped = isPackaging
      ? Math.min(5, Math.max(0.05, meters))
      : Math.min(100, Math.max(1, meters));
    commitScene((prev) => ({
      ...prev,
      floor: { ...prev.floor, [axis]: Math.round(clamped * 10000) / 10000 },
    }));
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const imported = parseSceneJson(text);
      setScene(imported);
      setCloudRevision(null);
      setPast([]);
      setFuture([]);
      setSelectedId(imported.objects[0]?.id ?? null);
      setIsDirty(false);
      setBannerError(null);
      setMode('editor');
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'ไม่สามารถอ่านไฟล์ JSON ได้');
    }
  };

  const handleImportAsset = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const { assetRef, persistenceWarning } = await assetStoreRef.current.importFile(file, scene.assets);
      setAssetVersion((v) => v + 1);
      setBannerError(persistenceWarning ?? null);

      if (isModelAsset(assetRef)) {
        const modelObj: SceneObject = {
          id: `model-${Date.now()}-${scene.objects.length + 1}`,
          name: assetRef.name.replace(/\.(glb|gltf)$/i, ''),
          kind: 'model',
          position: { x: 0, y: 0, z: 0 },
          rotation: { x: 0, y: 0, z: 0 },
          scale: { x: 1, y: 1, z: 1 },
          color: '#ffffff',
          assetRef: assetRef.assetId,
        };
        commitScene((prev) => ({
          ...prev,
          assets: prev.assets.some((a) => a.assetId === assetRef.assetId)
            ? prev.assets
            : [...prev.assets, assetRef],
          objects: [...prev.objects, modelObj],
        }));
        setSelectedId(modelObj.id);
      } else if (isImageAsset(assetRef)) {
        if (selectedObject && selectedObject.kind !== 'model') {
          commitScene((prev) => ({
            ...prev,
            assets: prev.assets.some((a) => a.assetId === assetRef.assetId)
              ? prev.assets
              : [...prev.assets, assetRef],
            objects: prev.objects.map((obj) =>
              obj.id === selectedObject.id ? { ...obj, assetRef: assetRef.assetId } : obj,
            ),
          }));
        } else {
          const panelObj: SceneObject = {
            id: `panel-${Date.now()}-${scene.objects.length + 1}`,
            name: assetRef.name.replace(/\.(png|jpg|jpeg|webp)$/i, ''),
            kind: 'plane',
            position: { x: 0, y: 1.2, z: 0 },
            rotation: { x: 0, y: 0, z: 0 },
            scale: { x: 2, y: 2.4, z: 1 },
            color: '#ffffff',
            assetRef: assetRef.assetId,
          };
          commitScene((prev) => ({
            ...prev,
            assets: prev.assets.some((a) => a.assetId === assetRef.assetId)
              ? prev.assets
              : [...prev.assets, assetRef],
            objects: [...prev.objects, panelObj],
          }));
          setSelectedId(panelObj.id);
        }
      }
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'นำเข้าไฟล์ asset ไม่สำเร็จ');
    }
  };

  const handleSaveProject = async () => {
    if (cloudRevision !== null) return cloudAction(() => saveCloud(false));
    try {
      const { revision, warning } = await storageRef.current.saveProject(scene, scene.revision);
      setScene((prev) => ({ ...prev, revision }));
      setIsDirty(false);
      setLocalDraftSavedAt(null);
      setPendingRecovery(null);
      await clearActiveDraft();
      setBannerError(warning ?? null);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'บันทึกโปรเจกต์ไม่สำเร็จ');
    }
  };

  const handleExportJson = () => {
    const json = serializeSceneJson(scene);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeName =
      (scene.projectName || 'focus-3d-project').replace(/[^\w\s-]/g, '').trim() ||
      'focus-3d-project';
    a.download = `${safeName}.v2.json`;
    a.click();
    URL.revokeObjectURL(url);
    if (scene.assets.length > 0) {
      setBannerError(
        'ส่งออกไฟล์ JSON แล้ว (หมายเหตุ: JSON ไม่ได้ฝังไฟล์รูปภาพ/GLB กรุณากด Save เพื่อบันทึกงานในเครื่องด้วย)',
      );
    }
  };

  return (
    <div className={`studio-shell ${cleanPreview ? 'is-clean-preview' : ''}`}>
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        style={{ display: 'none' }}
        onChange={handleImportJson}
      />
      <input
        ref={assetInputRef}
        type="file"
        accept=".glb,.gltf,.png,.jpg,.jpeg,.webp"
        style={{ display: 'none' }}
        onChange={handleImportAsset}
      />
      <input
        ref={quickArtworkInputRef}
        type="file"
        accept=".png,.jpg,.jpeg,.webp"
        style={{ display: 'none' }}
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          const target = pendingQuickSlotRef.current;
          if (!file || !target || isReadOnly) return;
          const aspectRatio = await new Promise<number>((resolve) => {
            const url = URL.createObjectURL(file);
            const img = new Image();
            img.onload = () => {
              const r = img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : 1;
              URL.revokeObjectURL(url);
              resolve(Math.round(r * 1000) / 1000);
            };
            img.onerror = () => {
              URL.revokeObjectURL(url);
              resolve(1);
            };
            img.src = url;
          });
          const { assetRef, persistenceWarning } = await assetStoreRef.current.importFile(file, scene.assets);
          setAssetVersion((v) => v + 1);
          if (persistenceWarning) setBannerError(persistenceWarning);
          commitScene((prev) => ({
            ...prev,
            assets: prev.assets.some((a) => a.assetId === assetRef.assetId)
              ? prev.assets
              : [...prev.assets, assetRef],
            objects: prev.objects.map((obj) => {
              if (obj.id !== target.objectId) return obj;
              const prevSlot = obj.artworks?.[target.slot];
              return {
                ...obj,
                artworks: {
                  ...obj.artworks,
                  [target.slot]: {
                    ...prevSlot,
                    assetRef: assetRef.assetId,
                    aspectRatio,
                  },
                },
              };
            }),
          }));
        }}
      />

      <div
        className="studio-window"
        data-stage={isPackaging ? (mode === 'export' ? 'render' : packagingStage) : mode}
      >
        {!cleanPreview && (
          <aside className="studio-rail" aria-label="Primary Navigation">
            <button
              type="button"
              className="rail-brand"
              onClick={() => navigateMode('projects')}
              title="Focus 3D Mockup Studio V2"
            >
              <Layers size={20} color="#ffffff" />
            </button>

            <nav className="rail-nav" aria-label="Workspace Mode">
              <button
                type="button"
                className={`rail-nav-btn ${mode === 'projects' ? 'is-active' : ''}`}
                onClick={() => navigateMode('projects')}
              >
                <span className="rail-nav-icon">
                  <FolderOpen size={18} />
                </span>
                <span className="rail-nav-label">Home</span>
              </button>
              <button
                type="button"
                className={`rail-nav-btn ${mode === 'editor' ? 'is-active' : ''}`}
                onClick={() => navigateMode('editor')}
              >
                <span className="rail-nav-icon">
                  <Box size={18} />
                </span>
                <span className="rail-nav-label">3D View</span>
              </button>
              <button
                type="button"
                className={`rail-nav-btn ${mode === 'plan2d' ? 'is-active' : ''}`}
                onClick={() => navigateMode('plan2d')}
              >
                <span className="rail-nav-icon">
                  <Ruler size={18} />
                </span>
                <span className="rail-nav-label">2D Plan</span>
              </button>
              <button
                type="button"
                className={`rail-nav-btn ${mode === 'export' ? 'is-active' : ''}`}
                onClick={() => navigateMode('export')}
              >
                <span className="rail-nav-icon">
                  <Download size={18} />
                </span>
                <span className="rail-nav-label">Export</span>
              </button>
            </nav>

            <div className="rail-footer">
              <button
                type="button"
                className="rail-util-btn"
                onClick={() => setShortcutOpen(true)}
                title="Keyboard Shortcuts (?)"
                aria-label="Keyboard Shortcuts"
              >
                <HelpCircle size={17} />
              </button>
            </div>
          </aside>
        )}

        <div className="studio-main">
          {!cleanPreview && (
          <header className="studio-header">
            <div className="header-left">
              <input
                className="project-title-input"
                disabled={isReadOnly}
                value={scene.projectName}
                onChange={(e) => {
                  const name = e.target.value;
                  commitScene((prev) => ({ ...prev, projectName: name }));
                }}
                aria-label="Project Name"
              />
              <div className="header-meta">
                <span className="workspace-pill">
                  {isPackaging ? 'Packaging (mm)' : 'Booth (m)'}
                </span>
                <span>
                  {Math.round(scene.floor.width * unitFactor * 100) / 100}
                  {unitLabel} × {Math.round(scene.floor.depth * unitFactor * 100) / 100}
                  {unitLabel} · {scene.objects.length} objects
                </span>
              </div>
            </div>

            {isPackaging && (mode === 'editor' || mode === 'export') && (
              <nav className="stage-switcher" aria-label="Packaging Workflow">
                {(
                  [
                    { id: 'modeling', label: 'Modeling', icon: <Box size={13} /> },
                    { id: 'texturing', label: 'Texturing', icon: <ImageIcon size={13} /> },
                    { id: 'lighting', label: 'Lighting', icon: <Sun size={13} /> },
                    { id: 'render', label: 'Render', icon: <Sparkles size={13} /> },
                  ] as const
                ).map((item) => {
                  const active =
                    item.id === 'render'
                      ? mode === 'export'
                      : mode === 'editor' && packagingStage === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`stage-pill ${active ? 'is-active' : ''}`}
                      data-stage-btn={item.id}
                      onClick={() => {
                        if (item.id === 'render') {
                          setPackagingStage('render');
                          navigateMode('export');
                        } else {
                          setPackagingStage(item.id);
                          if (mode !== 'editor') navigateMode('editor');
                        }
                      }}
                    >
                      {item.icon}
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            )}

            <div className="header-actions">
              <div className={`save-pill ${isDirty ? 'is-dirty' : ''}`}>
                {cloudRevision !== null ? 'Drive · v' + cloudRevision + (isDirty ? ' · ยังไม่ได้บันทึก' : '') : isDirty
                  ? localDraftSavedAt
                    ? `Draft ${new Date(localDraftSavedAt).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })}`
                    : 'Unsaved draft'
                  : 'Synced'}
              </div>
              <button
                type="button"
                className="header-btn"
                onClick={() => {
                  setRevisions(storageRef.current.listRevisions(scene.projectId));
                  setRevisionModalOpen(true);
                }}
                title="Revision History & Backup"
              >
                <History size={14} />
                <span>History</span>
              </button>
              <button
                type="button"
                className="header-btn"
                onClick={() => fileInputRef.current?.click()}
                title="Import JSON (supports v6)"
              >
                <Upload size={14} />
                <span>Import</span>
              </button>
              <button
                type="button"
                className="header-btn"
                onClick={handleExportJson}
                title="Export V2 JSON"
              >
                <Download size={14} />
                <span>JSON</span>
              </button>
              <button
                type="button"
                className="header-btn is-primary"
                disabled={isReadOnly || cloudBusy}
                onClick={() => void handleSaveProject()}
                title={cloudRevision === null ? 'Save locally' : 'Save to Google Drive'}
              >
                <Save size={14} />
                <span>Save</span>
              </button>
            </div>
          </header>
          )}

      {isReadOnly && (
        <div className="warning-banner" role="status">
          <span>
            <Lock size={13} style={{ verticalAlign: '-2px', marginRight: 6 }} />
            โหมดอ่านอย่างเดียว (Viewer): คุณสามารถดูและส่งออกไฟล์ได้ แต่ไม่สามารถแก้ไขหรือบันทึกโปรเจกต์นี้
          </span>
        </div>
      )}

      {pendingRecovery && (
        <div className="draft-banner" role="status">
          <span>
            พบฉบับร่างที่บันทึกไว้ในเครื่อง (
            <strong>{pendingRecovery.scene.projectName}</strong> ·{' '}
            {new Date(pendingRecovery.savedAt).toLocaleString('th-TH')})
          </span>
          <div className="draft-banner-actions">
            <button
              type="button"
              className="draft-restore-btn"
              onClick={() => {
                setScene(pendingRecovery.scene);
                setCloudRevision(null);
                setPast([]);
                setFuture([]);
                setSelectedIds(
                  pendingRecovery.scene.objects[0]?.id
                    ? [pendingRecovery.scene.objects[0].id]
                    : [],
                );
                setIsDirty(true);
                setLocalDraftSavedAt(pendingRecovery.savedAt);
                setPendingRecovery(null);
              }}
            >
              กู้คืนฉบับร่าง
            </button>
            <button
              type="button"
              onClick={() => {
                setPendingRecovery(null);
                void clearActiveDraft();
              }}
            >
              ทิ้งฉบับร่าง
            </button>
          </div>
        </div>
      )}

      {bannerError && (
        <div className="error-banner" role="alert">
          <span>{bannerError}</span>
          <button type="button" onClick={() => setBannerError(null)}>
            Dismiss
          </button>
        </div>
      )}

      {missingAssetIds.length > 0 && (
        <div className="warning-banner" role="status">
          <span>
            <AlertTriangle size={14} style={{ verticalAlign: '-2px', marginRight: 6 }} />
            พบ {missingAssetIds.length} asset ที่ยังไม่มีไฟล์ binary ในเครื่อง (แสดงเป็นกรอบสีส้ม)
          </span>
          <button type="button" onClick={() => assetInputRef.current?.click()}>
            นำเข้าไฟล์ GLB/รูปภาพ
          </button>
        </div>
      )}

      {mode === 'editor' || mode === 'plan2d' ? (
        <>
          {!cleanPreview && (
            <EditorBreadcrumbs
              projectName={scene.projectName}
              modeLabel={mode === 'editor' ? '3D Editor' : '2D Plan'}
              selectedName={selectedObject?.name ?? null}
              leftOpen={leftOpen}
              rightOpen={rightOpen}
              canBack={navIndex > 0}
              canForward={navIndex < navHistory.length - 1}
              onGoProjects={() => navigateMode('projects')}
              onNavBack={navBack}
              onNavForward={navForward}
              onToggleLeft={() => setLeftOpen((o) => !o)}
              onToggleRight={() => setRightOpen((o) => !o)}
            />
          )}
          <div
            className="studio-body"
            style={{
              gridTemplateColumns: cleanPreview
                ? '0px 1fr 0px'
                : `${leftOpen ? '252px' : '0px'} 1fr ${rightOpen ? '292px' : '0px'}`,
              gap: cleanPreview ? '0px' : undefined,
            }}
          >
            <aside className={`panel panel-left ${leftOpen ? '' : 'is-collapsed'}`}>
            <div className="panel-section">
              <div className="panel-title">Floor Size ({unitLabel})</div>
              <div className="floor-inputs">
                <label className="axis-field">
                  <span>WIDTH ({unitLabel.toUpperCase()})</span>
                  <input
                    type="number"
                    disabled={isReadOnly}
                    min={isPackaging ? 50 : 1}
                    max={isPackaging ? 5000 : 100}
                    step={isPackaging ? 10 : 0.5}
                    value={Math.round(scene.floor.width * unitFactor * 100) / 100}
                    onChange={(e) => updateFloorSize('width', e.target.value)}
                  />
                </label>
                <label className="axis-field">
                  <span>DEPTH ({unitLabel.toUpperCase()})</span>
                  <input
                    type="number"
                    disabled={isReadOnly}
                    min={isPackaging ? 50 : 1}
                    max={isPackaging ? 5000 : 100}
                    step={isPackaging ? 10 : 0.5}
                    value={Math.round(scene.floor.depth * unitFactor * 100) / 100}
                    onChange={(e) => updateFloorSize('depth', e.target.value)}
                  />
                </label>
              </div>
            </div>

            <div className="panel-section">
              <div className="panel-title">Add Object</div>
              <div className="tool-grid">
                <button type="button" className="tool-btn" onClick={() => addObject('box')}>
                  <Box size={16} />
                  <span>Box</span>
                </button>
                <button type="button" className="tool-btn" onClick={() => addObject('plane')}>
                  <Square size={16} />
                  <span>Panel</span>
                </button>
                <button type="button" className="tool-btn" onClick={() => addObject('cylinder')}>
                  <Cylinder size={16} />
                  <span>Pillar</span>
                </button>
              </div>
            </div>

            <div className="panel-section">
              <div className="panel-title">
                {isPackaging ? 'Packaging Presets' : 'Booth Presets'}
              </div>
              {isPackaging ? (
                <div className="tool-grid">
                  <button
                    type="button"
                    className="tool-btn"
                    disabled={isReadOnly}
                    onClick={() => addPackagingPreset('box')}
                  >
                    <Box size={16} />
                    <span>Box</span>
                  </button>
                  <button
                    type="button"
                    className="tool-btn"
                    disabled={isReadOnly}
                    onClick={() => addPackagingPreset('bottle')}
                  >
                    <Cylinder size={16} />
                    <span>Bottle</span>
                  </button>
                  <button
                    type="button"
                    className="tool-btn"
                    disabled={isReadOnly}
                    onClick={() => addPackagingPreset('jar')}
                  >
                    <Cylinder size={16} />
                    <span>Jar</span>
                  </button>
                  <button
                    type="button"
                    className="tool-btn"
                    disabled={isReadOnly}
                    onClick={() => addPackagingPreset('lid')}
                  >
                    <Layers size={16} />
                    <span>Lid</span>
                  </button>
                  <button
                    type="button"
                    className="tool-btn"
                    disabled={isReadOnly}
                    onClick={() => addPackagingPreset('hc8010')}
                  >
                    <Cylinder size={16} />
                    <span>HC8010</span>
                  </button>
                  <button
                    type="button"
                    className="tool-btn"
                    disabled={isReadOnly}
                    onClick={() => addPackagingPreset('hc8010-filled')}
                  >
                    <Sparkles size={16} />
                    <span>HC8010 Filled</span>
                  </button>
                </div>
              ) : (
                <div className="tool-grid">
                  <button type="button" className="tool-btn" onClick={() => addPreset('stage')}>
                    <Layers size={16} />
                    <span>Stage</span>
                  </button>
                  <button type="button" className="tool-btn" onClick={() => addPreset('stair')}>
                    <Ruler size={16} />
                    <span>Stair</span>
                  </button>
                  <button type="button" className="tool-btn" onClick={() => addPreset('counter')}>
                    <Box size={16} />
                    <span>Counter</span>
                  </button>
                </div>
              )}
              {isPackaging && (
                <>
                  <div className="panel-title" style={{ marginTop: 14 }}>
                    Props &amp; Scene Presets
                  </div>
                  <div className="tool-grid" style={{ marginBottom: 8 }}>
                    <button
                      type="button"
                      className="tool-btn"
                      disabled={isReadOnly}
                      onClick={() => addPackagingProp('pedestal')}
                    >
                      <Cylinder size={15} />
                      <span>Pedestal</span>
                    </button>
                    <button
                      type="button"
                      className="tool-btn"
                      disabled={isReadOnly}
                      onClick={() => addPackagingProp('bubble')}
                    >
                      <Sparkles size={15} />
                      <span>Bubble</span>
                    </button>
                    <button
                      type="button"
                      className="tool-btn"
                      disabled={isReadOnly}
                      onClick={() => addPackagingProp('ribbon')}
                    >
                      <RotateCw size={15} />
                      <span>Ribbon</span>
                    </button>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                    <button
                      type="button"
                      className="mini-action-btn"
                      disabled={isReadOnly}
                      onClick={() => applyPackagingScenePreset('floating-product')}
                    >
                      + Floating
                    </button>
                    <button
                      type="button"
                      className="mini-action-btn"
                      disabled={isReadOnly}
                      onClick={() => applyPackagingScenePreset('clean-skincare')}
                    >
                      + Skincare
                    </button>
                    <button
                      type="button"
                      className="mini-action-btn"
                      disabled={isReadOnly}
                      onClick={() => applyPackagingScenePreset('ribbon-spotlight')}
                    >
                      + Ribbon
                    </button>
                  </div>

                  <div className="panel-title" style={{ marginTop: 14 }}>
                    Camera &amp; Frame
                  </div>
                  <div className="floor-inputs" style={{ marginBottom: 6 }}>
                    <label className="axis-field">
                      <span>FOV ({scene.cameraFov ?? 45}°)</span>
                      <input
                        type="range"
                        min={25}
                        max={75}
                        step={1}
                        value={scene.cameraFov ?? 45}
                        onChange={(e) => {
                          const nextFov = Number(e.target.value);
                          setScene((prev) => ({ ...prev, cameraFov: nextFov }));
                        }}
                      />
                    </label>
                    <label className="axis-field">
                      <span>FRAME</span>
                      <select
                        className="sort-select"
                        style={{ padding: '4px 6px', fontSize: 11 }}
                        value={scene.aspectRatio ?? 'free'}
                        onChange={(e) =>
                          setScene((prev) => ({
                            ...prev,
                            aspectRatio: e.target.value as AspectRatioPreset,
                          }))
                        }
                      >
                        <option value="free">Free</option>
                        <option value="1:1">1:1</option>
                        <option value="4:5">4:5</option>
                        <option value="16:9">16:9</option>
                      </select>
                    </label>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                    <button
                      type="button"
                      className="mini-action-btn"
                      onClick={saveCurrentCameraView}
                    >
                      + Save View
                    </button>
                    {(scene.cameraViews ?? []).map((view) => (
                      <span
                        key={view.id}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}
                      >
                        <button
                          type="button"
                          className="mini-action-btn"
                          onClick={() => {
                            if (view.fov) {
                              setScene((prev) => ({ ...prev, cameraFov: view.fov }));
                            }
                            viewportRef.current?.setCameraPose({
                              pos: view.pos,
                              target: view.target,
                            });
                          }}
                        >
                          {view.name}
                        </button>
                        <button
                          type="button"
                          className="icon-danger-btn"
                          style={{ padding: '2px 4px' }}
                          title="Delete view"
                          onClick={() => {
                            setScene((prev) => ({
                              ...prev,
                              cameraViews: (prev.cameraViews ?? []).filter(
                                (v) => v.id !== view.id,
                              ),
                            }));
                            setIsDirty(true);
                          }}
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                </>
              )}
            </div>

            <div className="panel-section">
              <div className="panel-title">Media & 3D Assets ({scene.assets.length})</div>
              <div className="asset-actions">
                <button
                  type="button"
                  className="tool-btn"
                  onClick={() => assetInputRef.current?.click()}
                >
                  <FileBox size={16} />
                  <span>GLB</span>
                </button>
                <button
                  type="button"
                  className="tool-btn"
                  onClick={() => assetInputRef.current?.click()}
                >
                  <ImageIcon size={16} />
                  <span>Image</span>
                </button>
              </div>
            </div>

            <div className="panel-section">
              <div className="left-subtabs">
                <button
                  type="button"
                  className={`left-subtab ${leftTab === 'objects' ? 'is-active' : ''}`}
                  onClick={() => setLeftTab('objects')}
                >
                  Objects ({scene.objects.length})
                </button>
                <button
                  type="button"
                  className={`left-subtab ${leftTab === 'parts' ? 'is-active' : ''}`}
                  onClick={() => setLeftTab('parts')}
                >
                  Parts
                </button>
              </div>

              {leftTab === 'objects' ? (
                <>
                  {selectedIds.length > 1 && (
                    <div className="panel-title">{selectedIds.length} selected</div>
                  )}
                  <ul className="object-list">
                    {scene.objects.map((obj) => {
                      const isSel = selectedIds.includes(obj.id);
                      const isHidden = obj.visible === false;
                      const isLocked = Boolean(obj.locked);
                      return (
                        <li
                          key={obj.id}
                          className={`object-row ${isSel ? 'is-selected' : ''}`}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            setSelectedId(obj.id, false);
                            setContextMenu({
                              objectId: obj.id,
                              x: Math.min(e.clientX, window.innerWidth - 220),
                              y: Math.min(e.clientY, window.innerHeight - 320),
                            });
                          }}
                        >
                          <button
                            type="button"
                            className="object-item"
                            onClick={(e) => setSelectedId(obj.id, e.shiftKey || e.metaKey || e.ctrlKey)}
                            onDoubleClick={() => triggerFocus(obj.id)}
                            title="Click to select, Double-click to Focus, Shift/Cmd+Click for multi-select"
                          >
                            <span className="swatch" style={{ backgroundColor: obj.color }} />
                            <span className={`object-name ${isHidden ? 'is-hidden' : ''}`}>
                              {obj.name}
                              {obj.groupId ? ' •' : ''}
                            </span>
                          </button>
                          <button
                            type="button"
                            className="row-icon-btn"
                            onClick={() =>
                              commitScene((prev) => ({
                                ...prev,
                                objects: toggleObjectFlag(prev.objects, obj.id, 'visible'),
                              }))
                            }
                            title={isHidden ? 'Show object' : 'Hide object'}
                          >
                            {isHidden ? <EyeOff size={13} /> : <Eye size={13} />}
                          </button>
                          <button
                            type="button"
                            className={`row-icon-btn ${isLocked ? 'is-locked' : ''}`}
                            onClick={() =>
                              commitScene((prev) => ({
                                ...prev,
                                objects: toggleObjectFlag(prev.objects, obj.id, 'locked'),
                              }))
                            }
                            title={isLocked ? 'Unlock object' : 'Lock object'}
                          >
                            {isLocked ? <Lock size={13} /> : <Unlock size={13} />}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </>
              ) : (
                <PartsPanel
                  objects={scene.objects}
                  groups={scene.groups}
                  selectedIds={selectedIds}
                  onSelect={(id) => setSelectedId(id, false)}
                  onAutoAssignPartIds={() => {
                    if (isReadOnly) return;
                    commitScene((prev) => ({
                      ...prev,
                      objects: prev.objects.map((obj, idx) =>
                        obj.locked || obj.partId?.trim()
                          ? obj
                          : { ...obj, partId: `PART-${String(idx + 1).padStart(3, '0')}` },
                      ),
                    }));
                  }}
                />
              )}
            </div>
          </aside>

          <main className="viewport-area">
            {mode === 'editor' ? (
              <>
                {cleanPreview ? (
                  <button
                    type="button"
                    className="exit-preview-pill"
                    onClick={() => setCleanPreview(false)}
                  >
                    Exit Preview (Esc)
                  </button>
                ) : (
                <div className="gizmo-toolbar" role="toolbar" aria-label="Transform and View Tools">
                  <button
                    type="button"
                    className={`gizmo-btn ${gizmoMode === 'select' && !boxSelectMode ? 'is-active' : ''}`}
                    onClick={() => {
                      setBoxSelectMode(false);
                      setGizmoMode('select');
                    }}
                    title="Select (V)"
                  >
                    <MousePointer size={14} />
                    <span>Select</span>
                  </button>
                  <button
                    type="button"
                    className={`gizmo-btn ${boxSelectMode ? 'is-active' : ''}`}
                    onClick={() => setBoxSelectMode((b) => !b)}
                    title="Box / Marquee Select (B) or Shift+Drag"
                  >
                    <Square size={14} />
                    <span>Box Select</span>
                  </button>
                  <button
                    type="button"
                    className={`gizmo-btn ${gizmoMode === 'translate' ? 'is-active' : ''}`}
                    onClick={() => {
                      setBoxSelectMode(false);
                      setGizmoMode('translate');
                    }}
                    title="Move (W)"
                  >
                    <Move size={14} />
                    <span>Move</span>
                  </button>
                  <button
                    type="button"
                    className={`gizmo-btn ${gizmoMode === 'rotate' ? 'is-active' : ''}`}
                    onClick={() => {
                      setBoxSelectMode(false);
                      setGizmoMode('rotate');
                    }}
                    title="Rotate (E)"
                  >
                    <RotateCw size={14} />
                    <span>Rotate</span>
                  </button>
                  <button
                    type="button"
                    className={`gizmo-btn ${gizmoMode === 'scale' ? 'is-active' : ''}`}
                    onClick={() => {
                      setBoxSelectMode(false);
                      setGizmoMode('scale');
                    }}
                    title="Scale (R)"
                  >
                    <Maximize2 size={14} />
                    <span>Scale</span>
                  </button>
                  <button
                    type="button"
                    className={`gizmo-btn ${snapEnabled ? 'is-active' : ''}`}
                    onClick={() => setSnapEnabled((s) => !s)}
                    title="Grid Snap 0.25m / 15°"
                  >
                    <Magnet size={14} />
                    <span>Snap</span>
                  </button>
                  <button
                    type="button"
                    className="gizmo-btn"
                    onClick={handleDuplicateSelected}
                    disabled={selectedIds.length === 0 || isReadOnly}
                    title="Duplicate (Cmd/Ctrl+D)"
                  >
                    <Copy size={14} />
                  </button>
                  {selectedIds.length >= 2 && (
                    <button
                      type="button"
                      className="gizmo-btn"
                      disabled={isReadOnly}
                      onClick={() => commitScene((prev) => groupSelectedObjects(prev, selectedIds), 'Group objects')}
                      title="Group selected"
                    >
                      <Group size={14} />
                    </button>
                  )}
                  {selectedObject?.groupId && (
                    <button
                      type="button"
                      className="gizmo-btn"
                      disabled={isReadOnly}
                      onClick={() => commitScene((prev) => ungroupSelectedObjects(prev, selectedIds), 'Ungroup objects')}
                      title="Ungroup selected"
                    >
                      <Ungroup size={14} />
                    </button>
                  )}
                  <span className="toolbar-sep" />
                  <button
                    type="button"
                    className="gizmo-btn"
                    onClick={undo}
                    disabled={past.length === 0 || isReadOnly}
                    title={
                      past.length > 0
                        ? `Undo: ${past[past.length - 1].label} (Cmd/Ctrl+Z)`
                        : 'Undo (Nothing to undo)'
                    }
                  >
                    <Undo2 size={14} />
                  </button>
                  <button
                    type="button"
                    className="gizmo-btn"
                    onClick={redo}
                    disabled={future.length === 0 || isReadOnly}
                    title={
                      future.length > 0
                        ? `Redo: ${future[0].label} (Cmd/Ctrl+Shift+Z)`
                        : 'Redo (Nothing to redo)'
                    }
                  >
                    <Redo2 size={14} />
                  </button>
                  <span className="toolbar-sep" />
                  <button
                    type="button"
                    className="gizmo-btn"
                    onClick={() => triggerFocus(selectedId ?? 'all')}
                    title="Focus Selected (F)"
                  >
                    <Focus size={14} />
                    <span>Focus</span>
                  </button>
                  <button
                    type="button"
                    className="gizmo-btn"
                    onClick={() => triggerFocus('all')}
                    title="Fit All"
                  >
                    <Maximize size={14} />
                    <span>Fit All</span>
                  </button>
                  <button
                    type="button"
                    className={`gizmo-btn ${gridVisible ? 'is-active' : ''}`}
                    onClick={() => setGridVisible((g) => !g)}
                    title="Toggle Grid"
                  >
                    <Grid size={14} />
                  </button>
                  <button
                    type="button"
                    className={`gizmo-btn ${floorVisible ? 'is-active' : ''}`}
                    onClick={() => setFloorVisible((f) => !f)}
                    title="Toggle Floor Outline"
                  >
                    <Square size={14} />
                  </button>
                  {isPackaging && (
                    <button
                      type="button"
                      className={`gizmo-btn ${artworkGuideVisible ? 'is-active' : ''}`}
                      onClick={() => setArtworkGuideVisible((a) => !a)}
                      title="Toggle Artwork Surface Guide (White Grid)"
                    >
                      <ImageIcon size={14} />
                      <span>AW Guide</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className={`gizmo-btn ${lightingPanelOpen ? 'is-active' : ''}`}
                    onClick={() => {
                      setLightingPanelOpen((o) => !o);
                      setRightOpen(true);
                    }}
                    title="Lighting Studio"
                  >
                    <Sun size={14} />
                    <span>Lights</span>
                  </button>
                  <button
                    type="button"
                    className="gizmo-btn"
                    onClick={() => setCleanPreview(true)}
                    title="Clean Preview (Hide UI & Grid)"
                  >
                    <Eye size={14} />
                    <span>Preview</span>
                  </button>
                  <button
                    type="button"
                    className="gizmo-btn"
                    onClick={() => {
                      const dataUrl = viewportRef.current?.captureCleanPng();
                      if (!dataUrl) return;
                      const a = document.createElement('a');
                      a.href = dataUrl;
                      a.download = `${scene.projectName || 'focus3d'}-view.png`;
                      a.click();
                    }}
                    title="Export Current View (PNG)"
                  >
                    <Camera size={14} />
                  </button>
                </div>
                )}

                {!cleanPreview && (
                  <div className="viewport-nav-bar" role="toolbar" aria-label="Viewport Camera Navigation">
                    <button
                      type="button"
                      className="gizmo-btn"
                      disabled={!camCanBack}
                      onClick={() => viewportRef.current?.viewBack()}
                      title="Previous View"
                    >
                      <ArrowLeft size={13} />
                    </button>
                    <button
                      type="button"
                      className="gizmo-btn"
                      disabled={!camCanForward}
                      onClick={() => viewportRef.current?.viewForward()}
                      title="Next View"
                    >
                      <ArrowRight size={13} />
                    </button>
                    <button
                      type="button"
                      className="gizmo-btn"
                      onClick={() => viewportRef.current?.resetView()}
                      title="Home / Reset View"
                    >
                      <RotateCcw size={13} />
                    </button>
                    <button
                      type="button"
                      className="gizmo-btn"
                      onClick={() => viewportRef.current?.zoom(0.75)}
                      title="Zoom In"
                    >
                      <ZoomIn size={13} />
                    </button>
                    <button
                      type="button"
                      className="gizmo-btn"
                      onClick={() => viewportRef.current?.zoom(1.3)}
                      title="Zoom Out"
                    >
                      <ZoomOut size={13} />
                    </button>
                    <select
                      className="view-preset-select"
                      aria-label="Camera View Preset"
                      defaultValue="iso"
                      onChange={(e) => viewportRef.current?.setPreset(e.target.value as CameraPreset)}
                    >
                      <option value="iso">Iso</option>
                      <option value="top">Top</option>
                      <option value="front">Front</option>
                      <option value="back">Back</option>
                      <option value="left">Left</option>
                      <option value="right">Right</option>
                    </select>
                    <button
                      type="button"
                      className={`gizmo-btn ${isOrtho ? 'is-active' : ''}`}
                      onClick={() => viewportRef.current?.toggleProjection()}
                      title="Toggle Perspective / Orthographic"
                    >
                      <span>{isOrtho ? 'Ortho' : 'Persp'}</span>
                    </button>
                  </div>
                )}

                <Suspense fallback={<div className="home-empty">กำลังโหลดสตูดิโอ 3D...</div>}>
                  <Viewport3D
                    ref={viewportRef}
                  workspace={scene.workspace}
                  floor={scene.floor}
                  objects={scene.objects}
                  selectedId={selectedId}
                  selectedIds={selectedIds}
                  gizmoMode={isReadOnly ? 'select' : gizmoMode}
                  boxSelectMode={boxSelectMode}
                  snapEnabled={snapEnabled}
                  gridVisible={gridVisible}
                  floorVisible={floorVisible}
                  artworkGuideVisible={isPackaging && artworkGuideVisible}
                  guideOpacity={guideOpacity}
                  forceGuideOverArtwork={forceGuideOverArtwork}
                  cleanPreview={cleanPreview}
                  cameraFov={scene.cameraFov ?? 45}
                  lighting={scene.lighting}
                  background={scene.background}
                  focusRequest={focusRequest}
                  assetStore={assetStoreRef.current}
                  assetVersion={assetVersion}
                  onSelect={(id, additive) => {
                    if (!id) setActiveArtworkSlot(null);
                    setSelectedId(id, additive);
                  }}
                  onSelectMany={(ids, additive) => {
                    setSelectedIds((prev) =>
                      additive ? Array.from(new Set([...prev, ...ids])) : ids,
                    );
                    setBoxSelectMode(false);
                  }}
                  onArtworkSlotClick={(objectId, slot) => {
                    setActiveArtworkSlot({ objectId, slot });
                    setRightOpen(true);
                    const targetObj = scene.objects.find((o) => o.id === objectId);
                    if (!isReadOnly && targetObj && !targetObj.locked) {
                      pendingQuickSlotRef.current = { objectId, slot };
                      quickArtworkInputRef.current?.click();
                    }
                  }}
                  onObjectContextMenu={(objectId, clientX, clientY) => {
                    setContextMenu({
                      objectId,
                      x: Math.min(clientX, window.innerWidth - 220),
                      y: Math.min(clientY, window.innerHeight - 320),
                    });
                  }}
                  onFocusObject={(id) => triggerFocus(id)}
                  onTransformStart={() => {
                    preDragSceneRef.current = currentScene.current;
                  }}
                  onTransformEnd={() => {
                    const before = preDragSceneRef.current;
                    preDragSceneRef.current = null;
                    if (before && before !== currentScene.current) {
                      setPast((h) => [...h.slice(-(MAX_HISTORY - 1)), { scene: before, label: 'Transform object' }]);
                      setFuture([]);
                      setIsDirty(true);
                    }
                  }}
                  onTransformChange={(id, patch) => {
                    if (isReadOnly) return;
                    setScene((prev) => ({
                      ...prev,
                      objects: prev.objects.map((obj) =>
                        obj.id === id && !obj.locked ? { ...obj, ...patch } : obj,
                      ),
                    }));
                    setIsDirty(true);
                  }}
                  onCameraHistoryChange={(back, fwd, ortho) => {
                    setCamCanBack(back);
                    setCamCanForward(fwd);
                    setIsOrtho(ortho);
                  }}
                  onAssetError={(msg) => setBannerError(msg)}
                />
                {!cleanPreview && scene.aspectRatio && scene.aspectRatio !== 'free' && (
                  <div
                    className="aspect-frame-overlay"
                    data-ratio={scene.aspectRatio}
                    aria-hidden="true"
                  >
                    <span className="aspect-frame-label">{scene.aspectRatio}</span>
                  </div>
                )}
                </Suspense>
              </>
            ) : (
              <Suspense fallback={<div className="home-empty">กำลังโหลดแปลน 2D...</div>}>
                <Plan2DView
                floor={scene.floor}
                objects={scene.objects}
                selectedId={selectedId}
                onSelect={setSelectedId}
                onMoveObject={(id, x, z) => {
                  if (isReadOnly) return;
                  commitScene((prev) => ({
                    ...prev,
                    objects: prev.objects.map((obj) =>
                      obj.id === id ? { ...obj, position: { ...obj.position, x, z } } : obj,
                    ),
                  }));
                }}
              />
              </Suspense>
            )}
          </main>

          <aside className={`panel panel-right ${rightOpen ? '' : 'is-collapsed'}`}>
            {(lightingPanelOpen || (isPackaging && packagingStage === 'lighting')) && (
              <LightingStudioPanel
                lighting={scene.lighting}
                background={scene.background}
                disabled={isReadOnly}
                onChange={(next) => {
                  setScene((prev) => ({ ...prev, lighting: next }));
                  setIsDirty(true);
                }}
                onBackgroundChange={(nextBg) => {
                  setScene((prev) => ({ ...prev, background: nextBg }));
                  setIsDirty(true);
                }}
                onUploadBackgroundImage={async (file) => {
                  const { assetRef, persistenceWarning } = await assetStoreRef.current.importFile(file, scene.assets);
                  setAssetVersion((v) => v + 1);
                  if (persistenceWarning) setBannerError(persistenceWarning);
                  commitScene((prev) => ({
                    ...prev,
                    assets: prev.assets.some((a) => a.assetId === assetRef.assetId)
                      ? prev.assets
                      : [...prev.assets, assetRef],
                    background: {
                      ...(prev.background ?? { mood: 'clean-white', backdropMode: 'image' }),
                      backdropMode: 'image',
                      imageAssetRef: assetRef.assetId,
                    },
                  }));
                }}
                onReset={() => {
                  commitScene(
                    (prev) => ({
                      ...prev,
                      lighting: { ...LIGHTING_PRESETS['soft-product'].spec },
                      background: { mood: 'clean-white', backdropMode: 'mood' },
                    }),
                    'Reset Lighting & Background',
                  );
                }}
              />
            )}
            {selectedObject ? (
              <div className="panel-section">
                <div className="panel-header-row">
                  <div className="panel-title">Inspector</div>
                  <button
                    type="button"
                    className="icon-danger-btn"
                    onClick={deleteSelected}
                    disabled={Boolean(selectedObject.locked) || isReadOnly}
                    title={
                      selectedObject.locked || isReadOnly
                        ? 'Locked / Read-only'
                        : 'Delete selected object'
                    }
                  >
                    <Trash2 size={15} />
                  </button>
                </div>

                {(selectedObject.locked || isReadOnly) && (
                  <div className="locked-notice">
                    <Lock size={13} />
                    <span>
                      {isReadOnly
                        ? 'โหมด Viewer (อ่านอย่างเดียว)'
                        : 'วัตถุนี้ถูกล็อกอยู่ (ปลดล็อกที่แถบซ้ายเพื่อแก้ไข)'}
                    </span>
                  </div>
                )}

                <div className="quick-actions-bar">
                  <button
                    type="button"
                    className={`gizmo-btn ${isIsolated ? 'is-active' : ''}`}
                    onClick={toggleIsolate}
                    title="Isolate / Exit Isolate"
                  >
                    <Crosshair size={13} />
                    <span>{isIsolated ? 'Exit Isolate' : 'Isolate'}</span>
                  </button>
                  <button
                    type="button"
                    className="gizmo-btn"
                    disabled={Boolean(selectedObject.locked) || isReadOnly}
                    onClick={() =>
                      commitScene(
                        (prev) => ({
                          ...prev,
                          objects: centerSelectedOnFloor(prev.objects, selectedIds),
                        }),
                        'Center on floor',
                      )
                    }
                    title="Center on floor (X=0, Z=0)"
                  >
                    <span>Center</span>
                  </button>
                  {selectedIds.length >= 2 && (
                    <>
                      <button
                        type="button"
                        className="gizmo-btn"
                        disabled={isReadOnly}
                        onClick={() =>
                          commitScene(
                            (prev) => ({
                              ...prev,
                              objects: alignSelectedObjects(prev.objects, selectedIds, 'x'),
                            }),
                            'Align X',
                          )
                        }
                      >
                        <span>Align X</span>
                      </button>
                      <button
                        type="button"
                        className="gizmo-btn"
                        disabled={isReadOnly}
                        onClick={() =>
                          commitScene(
                            (prev) => ({
                              ...prev,
                              objects: alignSelectedObjects(prev.objects, selectedIds, 'z'),
                            }),
                            'Align Z',
                          )
                        }
                      >
                        <span>Align Z</span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    className="gizmo-btn"
                    disabled={Boolean(selectedObject.locked) || isReadOnly}
                    onClick={() => {
                      if (!window.confirm('รีเซ็ตตำแหน่งและการหมุนของวัตถุที่เลือก?')) return;
                      commitScene(
                        (prev) => ({
                          ...prev,
                          objects: resetSelectedTransforms(prev.objects, selectedIds),
                        }),
                        'Reset transform',
                      );
                    }}
                    title="Reset Position & Rotation"
                  >
                    <RotateCcw size={13} />
                    <span>Reset</span>
                  </button>
                </div>

                <label className="field">
                  <span>Name</span>
                  <input
                    disabled={Boolean(selectedObject.locked) || isReadOnly}
                    value={selectedObject.name}
                    onChange={(e) =>
                      updateSelected((obj) => ({ ...obj, name: e.target.value }))
                    }
                  />
                </label>

                {selectedObject.contents && (
                  <div className="artwork-slot-card" style={{ marginBottom: 10 }}>
                    <div className="panel-title" style={{ marginBottom: 8 }}>
                      Cookie Contents (400ml)
                    </div>
                    <label className="field">
                      <span>Fill Level</span>
                      <select
                        className="sort-select"
                        disabled={Boolean(selectedObject.locked) || isReadOnly}
                        value={selectedObject.contents.fillLevel}
                        onChange={(e) =>
                          updateSelected((obj) => ({
                            ...obj,
                            contents: {
                              ...(obj.contents ?? { fillLevel: 'filled', flavor: 'golden' }),
                              fillLevel: e.target.value as CookieFillLevel,
                            },
                          }))
                        }
                      >
                        <option value="filled">Filled (เต็มกระปุก)</option>
                        <option value="half">Half (ครึ่งกระปุก)</option>
                        <option value="empty">Empty (ว่าง)</option>
                      </select>
                    </label>
                    <label className="field">
                      <span>Cookie Flavor</span>
                      <select
                        className="sort-select"
                        disabled={Boolean(selectedObject.locked) || isReadOnly}
                        value={selectedObject.contents.flavor}
                        onChange={(e) => {
                          const fl = e.target.value as CookieFlavorKind;
                          updateSelected((obj) => ({
                            ...obj,
                            color:
                              fl === 'custom'
                                ? (obj.contents?.customColor ?? '#d59b52')
                                : fl === 'mixed'
                                  ? COOKIE_FLAVOR_COLORS.golden.hex
                                  : COOKIE_FLAVOR_COLORS[fl].hex,
                            contents: {
                              ...(obj.contents ?? { fillLevel: 'filled', flavor: 'golden' }),
                              flavor: fl,
                            },
                          }));
                        }}
                      >
                        <option value="golden">Original / Golden</option>
                        <option value="cocoa">Cocoa / Dark Brown</option>
                        <option value="red-velvet">Red Velvet (แดงน้ำตาล)</option>
                        <option value="custom">Custom Color</option>
                        <option value="mixed">Mixed (คละรส)</option>
                      </select>
                    </label>
                    {selectedObject.contents.flavor === 'custom' && (
                      <label className="field">
                        <span>Custom Cookie Color</span>
                        <input
                          type="color"
                          disabled={Boolean(selectedObject.locked) || isReadOnly}
                          value={selectedObject.contents.customColor ?? '#d59b52'}
                          onChange={(e) => {
                            const hex = e.target.value;
                            setScene((prev) => ({
                              ...prev,
                              objects: prev.objects.map((o) =>
                                o.id === selectedObject.id
                                  ? {
                                      ...o,
                                      color: hex,
                                      contents: {
                                        ...(o.contents ?? { fillLevel: 'filled', flavor: 'custom' }),
                                        flavor: 'custom',
                                        customColor: hex,
                                      },
                                    }
                                  : o,
                              ),
                            }));
                            setIsDirty(true);
                          }}
                        />
                      </label>
                    )}
                  </div>
                )}

                {selectedObject.kind !== 'model' && !selectedObject.contents && (
                  <>
                    <label className="field">
                      <span>Color</span>
                      <input
                        type="color"
                        disabled={Boolean(selectedObject.locked) || isReadOnly}
                        value={selectedObject.color}
                        onChange={(e) =>
                          updateSelected((obj) => ({ ...obj, color: e.target.value }))
                        }
                      />
                    </label>
                    <label className="field">
                      <span>Surface Finish</span>
                      <select
                        className="sort-select"
                        disabled={Boolean(selectedObject.locked) || isReadOnly}
                        value={selectedObject.finish ?? 'matte'}
                        onChange={(e) =>
                          updateSelected((obj) => ({
                            ...obj,
                            finish: e.target.value as MaterialFinish,
                          }))
                        }
                      >
                        <option value="matte">Matte (ทึบด้าน)</option>
                        <option value="glossy">Glossy (ทึบเงา)</option>
                        <option value="clear">Clear (ใส PET / แก้ว)</option>
                      </select>
                    </label>

                    <ArtworkInspector
                      object={selectedObject}
                      artworks={selectedObject.artworks}
                      assetStore={assetStoreRef.current}
                      disabled={Boolean(selectedObject.locked) || isReadOnly}
                      activeSlot={
                        activeArtworkSlot?.objectId === selectedObject.id
                          ? activeArtworkSlot.slot
                          : null
                      }
                      guideOpacity={guideOpacity}
                      forceGuideOverArtwork={forceGuideOverArtwork}
                      onGuideOpacityChange={setGuideOpacity}
                      onToggleForceGuide={() => setForceGuideOverArtwork((v) => !v)}
                      onAssignSlot={async (slot, file, aspectRatio) => {
                        const { assetRef, persistenceWarning } = await assetStoreRef.current.importFile(
                          file,
                          scene.assets,
                        );
                        setAssetVersion((v) => v + 1);
                        if (persistenceWarning) setBannerError(persistenceWarning);
                        commitScene((prev) => ({
                          ...prev,
                          assets: prev.assets.some((a) => a.assetId === assetRef.assetId)
                            ? prev.assets
                            : [...prev.assets, assetRef],
                          objects: prev.objects.map((obj) => {
                            if (obj.id !== selectedObject.id) return obj;
                            const prevSlot = obj.artworks?.[slot];
                            return {
                              ...obj,
                              artworks: {
                                ...obj.artworks,
                                [slot]: {
                                  ...prevSlot,
                                  assetRef: assetRef.assetId,
                                  aspectRatio,
                                  backMode: prevSlot?.backMode ?? 'white',
                                },
                              },
                            };
                          }),
                        }));
                      }}
                      onAssignBackSlot={async (slot, file) => {
                        const { assetRef, persistenceWarning } = await assetStoreRef.current.importFile(
                          file,
                          scene.assets,
                        );
                        setAssetVersion((v) => v + 1);
                        if (persistenceWarning) setBannerError(persistenceWarning);
                        commitScene((prev) => ({
                          ...prev,
                          assets: prev.assets.some((a) => a.assetId === assetRef.assetId)
                            ? prev.assets
                            : [...prev.assets, assetRef],
                          objects: prev.objects.map((obj) => {
                            if (obj.id !== selectedObject.id) return obj;
                            const prevSlot = obj.artworks?.[slot];
                            return {
                              ...obj,
                              artworks: {
                                ...obj.artworks,
                                [slot]: {
                                  ...(prevSlot ?? { assetRef: '' }),
                                  backMode: 'image',
                                  backAssetRef: assetRef.assetId,
                                },
                              },
                            };
                          }),
                        }));
                      }}
                      onUpdateSlot={(slot, patch) => {
                        updateSelected((obj) => ({
                          ...obj,
                          artworks: {
                            ...obj.artworks,
                            [slot]: obj.artworks?.[slot]
                              ? { ...obj.artworks[slot]!, ...patch }
                              : { assetRef: '', ...patch },
                          },
                        }));
                      }}
                      onPreviewSlot={(slot, patch) => {
                        if (isReadOnly || selectedObject.locked) return;
                        setScene((prev) => ({
                          ...prev,
                          objects: prev.objects.map((obj) =>
                            obj.id === selectedObject.id
                              ? {
                                  ...obj,
                                  artworks: {
                                    ...obj.artworks,
                                    [slot]: obj.artworks?.[slot]
                                      ? { ...obj.artworks[slot]!, ...patch }
                                      : { assetRef: '', ...patch },
                                  },
                                }
                              : obj,
                          ),
                        }));
                        setIsDirty(true);
                      }}
                      onSlotDragStart={() => {
                        preSlotDragSceneRef.current = currentScene.current;
                      }}
                      onSlotDragEnd={(label) => {
                        const before = preSlotDragSceneRef.current;
                        preSlotDragSceneRef.current = null;
                        if (before && before !== currentScene.current) {
                          setPast((h) => [...h.slice(-(MAX_HISTORY - 1)), { scene: before, label }]);
                          setFuture([]);
                          setIsDirty(true);
                        }
                      }}
                      onRemoveSlot={(slot) => {
                        updateSelected((obj) => {
                          if (!obj.artworks) return obj;
                          const nextArtworks = { ...obj.artworks };
                          delete nextArtworks[slot];
                          return { ...obj, artworks: nextArtworks };
                        });
                      }}
                    />
                  </>
                )}

                {selectedObject.assetRef && (
                  <div className="field">
                    <span>Asset Ref</span>
                    <div className="asset-ref-badge">{selectedObject.assetRef}</div>
                  </div>
                )}

                {(['position', 'scale', 'rotation'] as const).map((group) => {
                  const factor = group === 'rotation' ? 1 : unitFactor;
                  const unitSuffix = group === 'rotation' ? '°' : unitLabel;
                  return (
                    <div key={group} className="vec-group">
                      <div className="vec-label">
                        {group} ({unitSuffix})
                      </div>
                      <div className="vec-inputs">
                        {(['x', 'y', 'z'] as const).map((axis) => (
                          <label key={axis} className="axis-field">
                            <span>{axis.toUpperCase()}</span>
                            <input
                              type="number"
                              disabled={Boolean(selectedObject.locked) || isReadOnly}
                              step={group === 'rotation' ? 5 : isPackaging ? 1 : 0.1}
                              value={Math.round(selectedObject[group][axis] * factor * 100) / 100}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                if (Number.isNaN(val)) return;
                                const stored = val / factor;
                                updateSelected((obj) => ({
                                  ...obj,
                                  [group]: {
                                    ...obj[group],
                                    [axis]: Math.round(stored * 100000) / 100000,
                                  },
                                }));
                              }}
                            />
                          </label>
                        ))}
                      </div>
                    </div>
                  );
                })}

                <div className="spec-divider" />
                <div className="panel-title">Production Spec</div>

                <div className="floor-inputs" style={{ marginBottom: 10 }}>
                  <label className="field" style={{ marginBottom: 0 }}>
                    <span>Part ID</span>
                    <input
                      disabled={Boolean(selectedObject.locked) || isReadOnly}
                      placeholder="PART-001"
                      value={selectedObject.partId ?? ''}
                      onChange={(e) =>
                        updateSelected((obj) => ({ ...obj, partId: e.target.value }))
                      }
                    />
                  </label>
                  <label className="field" style={{ marginBottom: 0 }}>
                    <span>Qty</span>
                    <input
                      type="number"
                      min={1}
                      disabled={Boolean(selectedObject.locked) || isReadOnly}
                      value={selectedObject.qty ?? 1}
                      onChange={(e) => {
                        const qty = Math.max(1, Math.round(Number(e.target.value) || 1));
                        updateSelected((obj) => ({ ...obj, qty }));
                      }}
                    />
                  </label>
                </div>

                <label className="field">
                  <span>Material</span>
                  <input
                    disabled={Boolean(selectedObject.locked) || isReadOnly}
                    placeholder="เช่น ไม้อัดปิดลามิเนต, อะคริลิก"
                    value={selectedObject.material ?? ''}
                    onChange={(e) =>
                      updateSelected((obj) => ({ ...obj, material: e.target.value }))
                    }
                  />
                </label>

                <label className="field">
                  <span>Production Notes</span>
                  <input
                    disabled={Boolean(selectedObject.locked) || isReadOnly}
                    placeholder="หมายเหตุสำหรับฝ่ายผลิต"
                    value={selectedObject.productionNotes ?? ''}
                    onChange={(e) =>
                      updateSelected((obj) => ({ ...obj, productionNotes: e.target.value }))
                    }
                  />
                </label>
              </div>
            ) : (
              <div className="empty-inspector">
                <Plus size={18} />
                <p>เลือกวัตถุในฉากหรือเพิ่มชิ้นส่วนใหม่จากแถบซ้าย</p>
              </div>
            )}
          </aside>
        </div>
        </>
      ) : mode === 'projects' ? (
        <div style={{overflow:'auto'}}>
        <section style={{padding:'16px 24px',background:'white',display:'flex',gap:12,alignItems:'center',flexWrap:'wrap'}}>
          <strong>Google Drive</strong>
          <button className="header-btn" disabled={cloudBusy} onClick={() => void cloudAction(refreshCloud)}>
            {cloudBusy ? 'กำลังเชื่อมต่อ…' : cloudProjects ? 'รีเฟรช' : 'เชื่อมต่อ Google'}
          </button>
          {cloudProjects && <button className="primary-btn" disabled={cloudBusy || isReadOnly}
            onClick={() => void cloudAction(() => saveCloud(true))}>บันทึกงานปัจจุบันเป็นสำเนาบน Drive</button>}
          {cloudProjects?.length === 0 && <span>ยังไม่มีโปรเจกต์บน Drive</span>}
          {cloudProjects?.map(project => <button key={project.projectId} className="header-btn" disabled={cloudBusy}
            onClick={() => void cloudAction(async () => {
              if (isDirty && !window.confirm('เปิดงานจาก Drive และละทิ้งการแก้ไขที่ยังไม่ได้บันทึก?')) return;
              const loaded = await cloud.loadProject(project.projectId);
              if (currentScene.current !== scene) throw new Error('งานปัจจุบันเปลี่ยนระหว่างโหลด กรุณาเปิดใหม่');
              setScene(loaded);
              setCloudRevision(loaded.revision);
              setActiveRole(project.role);
              setPast([]);
              setFuture([]);
              setSelectedId(loaded.objects[0]?.id ?? null);
              setIsDirty(false);
              setLocalDraftSavedAt(null);
              setPendingRecovery(null);
              setMode('editor');
              setTimeout(() => triggerFocus('all'),60);
            })}>{project.projectName} · v{project.revision}</button>)}
        </section>
        <ProjectHome
          storage={storageRef.current}
          activeProjectId={scene.projectId}
          onOpenScene={(loaded, role) => {
            setCloudRevision(null);
            setScene(loaded);
            setActiveRole(role);
            setPast([]);
            setFuture([]);
            setSelectedId(loaded.objects[0]?.id ?? null);
            setIsDirty(false);
            setLocalDraftSavedAt(null);
            setPendingRecovery(null);
            setBannerError(null);
            setMode('editor');
            setTimeout(() => triggerFocus('all'), 60);
          }}
        />
        </div>
      ) : (
        <Suspense fallback={<div className="home-empty">กำลังโหลด Render Studio...</div>}>
          <ExportPanel
            scene={scene}
            assetStore={assetStoreRef.current}
            currentCameraPose={exportCameraPose}
            selectedIds={selectedIds}
          />
        </Suspense>
      )}
        </div>
      </div>

      <ShortcutModal open={shortcutOpen} onClose={() => setShortcutOpen(false)} />
      {contextMenu && (() => {
        const ctxObj = scene.objects.find((o) => o.id === contextMenu.objectId);
        if (!ctxObj) return null;
        const ctxLocked = Boolean(ctxObj.locked);
        const ctxHidden = ctxObj.visible === false;
        return (
          <div
            className="context-menu"
            role="menu"
            style={{ left: contextMenu.x, top: contextMenu.y }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <div className="context-menu-header">
              {selectedIds.length > 1 ? `${ctxObj.name} (+${selectedIds.length - 1})` : ctxObj.name}
            </div>
            {selectedIds.length >= 2 && (
              <button
                type="button"
                className="context-menu-item"
                disabled={isReadOnly}
                onClick={() => {
                  commitScene(
                    (prev) => groupSelectedObjects(prev, selectedIds),
                    'Group objects',
                  );
                  setContextMenu(null);
                }}
              >
                <Group size={14} />
                <span>Group Selected ({selectedIds.length})</span>
              </button>
            )}
            <button
              type="button"
              className="context-menu-item"
              onClick={() => {
                triggerFocus(ctxObj.id);
                setContextMenu(null);
              }}
            >
              <Focus size={14} />
              <span>Focus (F)</span>
            </button>
            <button
              type="button"
              className="context-menu-item"
              disabled={isReadOnly}
              onClick={() => {
                const { nextObjects, newIds } = duplicateSelectedObjects(scene.objects, [ctxObj.id]);
                if (newIds.length > 0) {
                  commitScene((prev) => ({ ...prev, objects: nextObjects }), 'Duplicate object');
                  setSelectedIds(newIds);
                }
                setContextMenu(null);
              }}
            >
              <Copy size={14} />
              <span>Duplicate (⌘D)</span>
            </button>
            <button
              type="button"
              className="context-menu-item"
              disabled={isReadOnly || ctxLocked}
              onClick={() => {
                commitScene(
                  (prev) => ({
                    ...prev,
                    objects: centerSelectedOnFloor(prev.objects, [ctxObj.id]),
                  }),
                  'Center on floor',
                );
                setContextMenu(null);
              }}
            >
              <Crosshair size={14} />
              <span>Center on Floor</span>
            </button>
            <button
              type="button"
              className="context-menu-item"
              onClick={() => {
                toggleIsolate();
                setContextMenu(null);
              }}
            >
              <Eye size={14} />
              <span>{isIsolated ? 'Exit Isolate' : 'Isolate'}</span>
            </button>
            <button
              type="button"
              className="context-menu-item"
              disabled={isReadOnly}
              onClick={() => {
                commitScene(
                  (prev) => ({
                    ...prev,
                    objects: toggleObjectFlag(prev.objects, ctxObj.id, 'visible'),
                  }),
                  ctxHidden ? 'Show object' : 'Hide object',
                );
                setContextMenu(null);
              }}
            >
              {ctxHidden ? <Eye size={14} /> : <EyeOff size={14} />}
              <span>{ctxHidden ? 'Show' : 'Hide'}</span>
            </button>
            <button
              type="button"
              className="context-menu-item"
              disabled={isReadOnly}
              onClick={() => {
                commitScene(
                  (prev) => ({
                    ...prev,
                    objects: toggleObjectFlag(prev.objects, ctxObj.id, 'locked'),
                  }),
                  ctxLocked ? 'Unlock object' : 'Lock object',
                );
                setContextMenu(null);
              }}
            >
              {ctxLocked ? <Unlock size={14} /> : <Lock size={14} />}
              <span>{ctxLocked ? 'Unlock' : 'Lock'}</span>
            </button>
            <button
              type="button"
              className="context-menu-item"
              disabled={isReadOnly || ctxLocked}
              onClick={() => {
                setContextMenu(null);
                if (!window.confirm('รีเซ็ตตำแหน่งและการหมุนของวัตถุที่เลือก?')) return;
                commitScene(
                  (prev) => ({
                    ...prev,
                    objects: resetSelectedTransforms(prev.objects, [ctxObj.id]),
                  }),
                  'Reset transform',
                );
              }}
            >
              <RotateCcw size={14} />
              <span>Reset Transform</span>
            </button>
            <div className="context-menu-sep" />
            <button
              type="button"
              className="context-menu-item is-danger"
              disabled={isReadOnly || ctxLocked}
              onClick={() => {
                commitScene(
                  (prev) => ({
                    ...prev,
                    objects: prev.objects.filter((o) => o.id !== ctxObj.id),
                  }),
                  `Delete ${ctxObj.name}`,
                );
                setSelectedIds((prev) => prev.filter((id) => id !== ctxObj.id));
                setContextMenu(null);
              }}
            >
              <Trash2 size={14} />
              <span>Delete</span>
            </button>
          </div>
        );
      })()}
      <RevisionModal
        open={revisionModalOpen}
        projectName={scene.projectName}
        revisions={revisions}
        isReadOnly={isReadOnly}
        onClose={() => setRevisionModalOpen(false)}
        onDownloadJson={(snap) => {
          const json = serializeSceneJson(snap.scene);
          const blob = new Blob([json], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${(snap.projectName || 'focus3d').replace(/[^\w\s-]/g, '').trim()}-v${snap.revision}.json`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        }}
        onRestore={(snap) => {
          if (isReadOnly) return;
          void storageRef.current
            .restoreRevisionAsNew(scene.projectId, snap.revisionId)
            .then((restored) => {
              commitScene(() => restored, `Restore v${snap.revision}`);
              setIsDirty(false);
              setRevisions(storageRef.current.listRevisions(scene.projectId));
              setRevisionModalOpen(false);
            });
        }}
      />
      <UnsavedModal
        open={unsavedModalOpen}
        projectName={scene.projectName}
        onCancel={() => setUnsavedModalOpen(false)}
        onDiscardAndLeave={() => {
          setUnsavedModalOpen(false);
          setIsDirty(false);
          setMode('projects');
          setNavHistory((prev) => [...prev.slice(0, navIndex + 1), 'projects']);
          setNavIndex((idx) => idx + 1);
        }}
        onSaveAndLeave={() => {
          void handleSaveProject().then(() => {
            setUnsavedModalOpen(false);
            setMode('projects');
            setNavHistory((prev) => [...prev.slice(0, navIndex + 1), 'projects']);
            setNavIndex((idx) => idx + 1);
          });
        }}
      />
    </div>
  );
}

export default App;

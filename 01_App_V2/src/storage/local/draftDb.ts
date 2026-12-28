import type { AssetRef, SceneState } from '../../types/scene';

const DB_NAME = 'focus3d_v2_local_db';
const DB_VERSION = 2;
const STORE_NAME = 'drafts';
const ASSETS_STORE_NAME = 'assets';
const ACTIVE_KEY = '__active_draft__';

export interface LocalDraftRecord {
  key: string;
  projectId: string;
  scene: SceneState;
  savedAt: string;
  isDirty: boolean;
}

export interface LocalAssetRecord {
  assetId: string;
  ref: AssetRef;
  blob: Blob;
  savedAt: string;
}

function openDraftDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(ASSETS_STORE_NAME)) {
        db.createObjectStore(ASSETS_STORE_NAME, { keyPath: 'assetId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Cannot open IndexedDB'));
  });
}

export async function saveLocalDraft(scene: SceneState, isDirty: boolean): Promise<string> {
  const db = await openDraftDb();
  const savedAt = new Date().toISOString();
  const record: LocalDraftRecord = {
    key: ACTIVE_KEY,
    projectId: scene.projectId,
    scene,
    savedAt,
    isDirty,
  };
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to write draft'));
  });
  db.close();
  return savedAt;
}

export async function loadActiveDraft(): Promise<LocalDraftRecord | null> {
  try {
    const db = await openDraftDb();
    const record = await new Promise<LocalDraftRecord | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(ACTIVE_KEY);
      req.onsuccess = () => resolve((req.result as LocalDraftRecord | undefined) ?? null);
      req.onerror = () => reject(req.error ?? new Error('Failed to read draft'));
    });
    db.close();
    return record;
  } catch {
    return null;
  }
}

export async function clearActiveDraft(): Promise<void> {
  try {
    const db = await openDraftDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(ACTIVE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to clear draft'));
    });
    db.close();
  } catch {
    // ignore storage cleanup errors
  }
}

export async function saveLocalAssetBlob(ref: AssetRef, blob: Blob): Promise<void> {
  if (typeof indexedDB === 'undefined') {
    throw new Error('IndexedDB is unavailable in this browser');
  }
  const db = await openDraftDb();
  const record: LocalAssetRecord = {
    assetId: ref.assetId,
    ref,
    blob,
    savedAt: new Date().toISOString(),
  };
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(ASSETS_STORE_NAME, 'readwrite');
    tx.objectStore(ASSETS_STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to persist asset binary'));
  });
  db.close();
}

export async function loadAllLocalAssetBlobs(): Promise<LocalAssetRecord[]> {
  if (typeof indexedDB === 'undefined') return [];
  try {
    const db = await openDraftDb();
    const records = await new Promise<LocalAssetRecord[]>((resolve, reject) => {
      const tx = db.transaction(ASSETS_STORE_NAME, 'readonly');
      const req = tx.objectStore(ASSETS_STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as LocalAssetRecord[] | undefined) ?? []);
      req.onerror = () => reject(req.error ?? new Error('Failed to read local assets'));
    });
    db.close();
    return records;
  } catch {
    return [];
  }
}

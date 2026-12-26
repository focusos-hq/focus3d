import type { SceneState } from '../../types/scene';

const DB_NAME = 'focus3d_v2_local_db';
const DB_VERSION = 1;
const STORE_NAME = 'drafts';
const ACTIVE_KEY = '__active_draft__';

export interface LocalDraftRecord {
  key: string;
  projectId: string;
  scene: SceneState;
  savedAt: string;
  isDirty: boolean;
}

function openDraftDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'key' });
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

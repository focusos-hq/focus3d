import {
  loadAllLocalAssetBlobs,
  saveLocalAssetBlob,
} from '../storage/local/draftDb';
import type { AssetRef } from '../types/scene';

const MAX_ASSET_BYTES = 100 * 1024 * 1024; // 100 MB

const ALLOWED_EXTENSIONS = new Set(['.glb', '.gltf', '.png', '.jpg', '.jpeg', '.webp']);

export interface StoredAsset {
  ref: AssetRef;
  blob: Blob;
  objectUrl: string;
}

function getExtension(filename: string): string {
  const idx = filename.lastIndexOf('.');
  return idx >= 0 ? filename.slice(idx).toLowerCase() : '';
}

function inferMimeType(file: File): string {
  if (file.type) return file.type;
  const ext = getExtension(file.name);
  if (ext === '.glb') return 'model/gltf-binary';
  if (ext === '.gltf') return 'model/gltf+json';
  if (ext === '.png') return 'image/png';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.webp') return 'image/webp';
  return 'application/octet-stream';
}

export function isModelAsset(ref: Pick<AssetRef, 'mimeType' | 'name'>): boolean {
  const ext = getExtension(ref.name);
  return (
    ref.mimeType === 'model/gltf-binary' ||
    ref.mimeType === 'model/gltf+json' ||
    ext === '.glb' ||
    ext === '.gltf'
  );
}

export function isImageAsset(ref: Pick<AssetRef, 'mimeType' | 'name'>): boolean {
  const ext = getExtension(ref.name);
  return (
    ref.mimeType.startsWith('image/') ||
    ext === '.png' ||
    ext === '.jpg' ||
    ext === '.jpeg' ||
    ext === '.webp'
  );
}

async function computeSha256Hex(buffer: ArrayBuffer): Promise<string> {
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export class AssetStore {
  private entries = new Map<string, StoredAsset>();
  private hashToId = new Map<string, string>();

  async importFile(
    file: File,
    existingRefs: AssetRef[],
  ): Promise<{ assetRef: AssetRef; isDuplicate: boolean; persistenceWarning?: string }> {
    const ext = getExtension(file.name);
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      throw new Error(`ไม่รองรับไฟล์ชนิดนี้ (${ext || 'unknown'}): รองรับเฉพาะ GLB, GLTF, PNG, JPG, WEBP`);
    }
    if (file.size === 0) {
      throw new Error('ไฟล์ว่างเปล่า (0 bytes)');
    }
    if (file.size > MAX_ASSET_BYTES) {
      throw new Error('ไฟล์มีขนาดเกิน 100 MB');
    }

    const buffer = await file.arrayBuffer();
    const hashSha256 = await computeSha256Hex(buffer);

    const existingId = this.hashToId.get(hashSha256);
    if (existingId && this.entries.has(existingId)) {
      const existing = this.entries.get(existingId)!;
      return { assetRef: existing.ref, isDuplicate: true };
    }

    const matchingMeta = existingRefs.find((r) => r.hashSha256 === hashSha256);
    const assetId = matchingMeta?.assetId ?? `asset-${hashSha256.slice(0, 12)}`;
    const mimeType = inferMimeType(file);
    const blob = new Blob([buffer], { type: mimeType });
    const objectUrl = URL.createObjectURL(blob);

    const assetRef: AssetRef = {
      assetId,
      name: file.name,
      mimeType,
      sizeBytes: file.size,
      hashSha256,
    };

    this.entries.set(assetId, { ref: assetRef, blob, objectUrl });
    this.hashToId.set(hashSha256, assetId);
    let persistenceWarning: string | undefined;
    try {
      await saveLocalAssetBlob(assetRef, blob);
    } catch {
      persistenceWarning =
        `นำเข้า ${file.name} แล้ว แต่ไม่สามารถบันทึกลง IndexedDB ในเครื่องได้ (พื้นที่อาจเต็มหรืออยู่ในโหมด Private) — ไฟล์อาจหายเมื่อรีเฟรช`;
    }

    return { assetRef, isDuplicate: false, persistenceWarning };
  }

  async hydrateFromLocalDb(): Promise<number> {
    const records = await loadAllLocalAssetBlobs();
    let added = 0;
    for (const rec of records) {
      if (this.entries.has(rec.assetId)) continue;
      const objectUrl = URL.createObjectURL(rec.blob);
      this.entries.set(rec.assetId, { ref: rec.ref, blob: rec.blob, objectUrl });
      if (rec.ref.hashSha256) {
        this.hashToId.set(rec.ref.hashSha256, rec.ref.assetId);
      }
      added += 1;
    }
    return added;
  }

  getObjectUrl(assetId: string): string | undefined {
    return this.entries.get(assetId)?.objectUrl;
  }

  getAsset(assetId: string): StoredAsset | undefined {
    return this.entries.get(assetId);
  }

  hasAsset(assetId: string): boolean {
    return this.entries.has(assetId);
  }

  disposeAsset(assetId: string): void {
    const entry = this.entries.get(assetId);
    if (!entry) return;
    URL.revokeObjectURL(entry.objectUrl);
    if (entry.ref.hashSha256) {
      this.hashToId.delete(entry.ref.hashSha256);
    }
    this.entries.delete(assetId);
  }

  disposeAll(): void {
    for (const entry of this.entries.values()) {
      URL.revokeObjectURL(entry.objectUrl);
    }
    this.entries.clear();
    this.hashToId.clear();
  }
}

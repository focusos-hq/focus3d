import { serializeSceneJson } from '../../lib/schemaAdapter';
import type { ProjectStorageAdapter, ProjectSummary } from '../../types/contracts';
import type { SceneState } from '../../types/scene';
import type { GoogleAuthAdapter } from './googleAuth';
import { getGoogleWorkspaceConfig } from './googleConfig';
import type { AssetStore } from '../../assets/assetStore';

const drive = 'https://www.googleapis.com';
type Snapshot = ProjectSummary & { sha256: string; size: number; archived: boolean };

async function digest(data: ArrayBuffer) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

export class RevisionConflict extends Error {}

export class GoogleDriveStorageAdapter implements ProjectStorageAdapter {
  constructor(private auth: GoogleAuthAdapter, private assets?: AssetStore) {}

  private headers() {
    const token = this.auth.getAccessToken();
    if (!token) throw new Error('กรุณาเข้าสู่ระบบ Google อีกครั้ง');
    return { Authorization: 'Bearer ' + token };
  }

  private async call<T>(request: Record<string, unknown>): Promise<T> {
    const res = await fetch(getGoogleWorkspaceConfig().appsScriptUrl, {
      method: 'POST',
      headers: { ...this.headers(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ function: 'workspace', parameters: [request] }),
    });
    const data = await res.json();
    if (!res.ok || data.error || !data.response?.result) {
      throw new Error(data.error?.details?.[0]?.errorMessage || data.error?.message || 'Apps Script ' + res.status);
    }
    const result = data.response.result;
    if (result.conflict) throw new RevisionConflict('มีเวอร์ชันใหม่บน Drive กรุณาเปิดใหม่หรือบันทึกเป็นสำเนา');
    return result;
  }

  async listProjects() {
    return (await this.call<{projects: Snapshot[]}>({action:'listProjects'})).projects;
  }

  async update(project: ProjectSummary, action: 'archive' | 'restore' | 'rename', projectName?: string) {
    return this.call<{revision:number}>({action, projectId:project.projectId, expectedRevision:project.revision, projectName});
  }

  async loadProject(projectId: string): Promise<SceneState> {
    const meta = await this.call<Snapshot>({action:'getProject', projectId});
    if (!meta.driveFileId) throw new Error('ไม่มีไฟล์ใน Drive');
    const response = await fetch(drive + '/drive/v3/files/' + encodeURIComponent(meta.driveFileId) + '?alt=media',
      {headers:this.headers(), cache:'no-store'});
    if (!response.ok) throw new Error('Drive download ' + response.status);
    const bytes = await response.arrayBuffer();
    if (bytes.byteLength !== meta.size || await digest(bytes) !== meta.sha256) throw new Error('ข้อมูลใน Drive ไม่ตรงกับเวอร์ชันที่บันทึก');
    const scene = JSON.parse(new TextDecoder().decode(bytes));
    if (scene.projectId !== projectId || !Array.isArray(scene.objects) || !scene.floor || !Array.isArray(scene.assets)) {
      throw new Error('Invalid project snapshot');
    }
    for (const ref of scene.assets) {
      if (!this.assets || !ref.hashSha256) throw new Error('Missing asset metadata');
      const cached = this.assets.getAsset(ref.assetId);
      if (cached?.ref.hashSha256 === ref.hashSha256) continue;
      const data = scene.embeddedAssets?.[ref.assetId];
      if (typeof data !== 'string' || !data.startsWith('data:')) throw new Error('Missing asset: ' + ref.name);
      const blob = await (await fetch(data)).blob();
      if (await digest(await blob.arrayBuffer()) !== ref.hashSha256) throw new Error('Asset checksum mismatch');
      const imported = await this.assets.importFile(new File([blob],ref.name,{type:ref.mimeType}),[ref]);
      if (imported.assetRef.assetId !== ref.assetId) throw new Error('Asset ID mismatch');
    }
    delete scene.embeddedAssets;
    return {...scene,revision:meta.revision,projectName:meta.projectName};
  }

  private async upload(blob: Blob, name: string) {
    const start = await fetch(drive + '/upload/drive/v3/files?uploadType=resumable', {
      method:'POST',
      headers:{...this.headers(),'Content-Type':'application/json','X-Upload-Content-Type':blob.type,
        'X-Upload-Content-Length':String(blob.size)},
      body:JSON.stringify({name,mimeType:blob.type}),
    });
    const url = start.headers.get('Location');
    if (!start.ok || !url || new URL(url).origin !== drive) throw new Error('Drive upload session ' + start.status);
    let offset = 0;
    let probe = false;
    let retries = 0;
    while (retries < 4) {
      const range = probe ? 'bytes */' + blob.size : 'bytes ' + offset + '-' + (blob.size-1) + '/' + blob.size;
      const response = await fetch(url, {method:'PUT', headers:{'Content-Type':blob.type,'Content-Range':range},
        body:probe ? new Blob([]) : blob.slice(offset)}).catch(() => null);
      if (response?.ok) {
        const result = await response.json();
        if (!result.id) throw new Error('Missing Drive file ID');
        return String(result.id);
      }
      if (response?.status === 308) {
        const end = response.headers.get('Range')?.match(/^bytes=0-(\d+)$/);
        const next = end ? Number(end[1])+1 : 0;
        if (next >= blob.size || next < offset) throw new Error('Invalid Drive upload offset');
        if (next === offset) retries++;
        offset = next;
        probe = false;
      } else {
        if (response && response.status < 500 && response.status !== 429) throw new Error('Drive upload ' + response.status);
        probe = true;
        await new Promise(resolve => setTimeout(resolve, 500 * 2 ** retries++));
      }
    }
    throw new Error('อัปโหลดไม่สำเร็จ โปรดบันทึกอีกครั้ง');
  }

  async saveProject(scene: SceneState, expectedRevision: number) {
    const embeddedAssets: Record<string,string> = Object.create(null);
    for (const ref of scene.assets) {
      const asset = this.assets?.getAsset(ref.assetId);
      if (!asset || !ref.hashSha256 || asset.ref.hashSha256 !== ref.hashSha256) throw new Error('กรุณานำเข้าไฟล์อีกครั้ง ' + ref.name);
      embeddedAssets[ref.assetId] = await new Promise<string>((resolve,reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(asset.blob);
      });
    }
    const snapshot = {...scene, revision:expectedRevision+1, embeddedAssets};
    const blob = new Blob([serializeSceneJson(snapshot)], {type:'application/json'});
    const sha256 = await digest(await blob.arrayBuffer());
    const requestId = crypto.randomUUID();
    const driveFileId = await this.upload(blob, scene.projectName + '-' + requestId + '.json');
    const commit = () => this.call<{revision:number}>({action:'commitRevision', requestId, driveFileId,
      projectId:scene.projectId, projectName:scene.projectName, expectedRevision, sha256, size:blob.size});
    try {
      return await commit();
    } catch (error) {
      if (error instanceof TypeError) return commit();
      if (error instanceof RevisionConflict) {
        await fetch(drive + '/drive/v3/files/' + encodeURIComponent(driveFileId), {
          method:'PATCH', headers:{...this.headers(),'Content-Type':'application/json'},
          body:JSON.stringify({trashed:true}),
        }).catch(() => null);
      }
      throw error;
    }
  }
}

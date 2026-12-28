import { SAMPLE_BOOTH_FIXTURE } from '../fixtures/sampleBooth';
import type { ProjectStorageAdapter, ProjectSummary } from '../types/contracts';
import type { SceneState, WorkspaceKind } from '../types/scene';

export interface StoredProjectMeta extends ProjectSummary {
  archived?: boolean;
  workspace?: WorkspaceKind;
}

const META_KEY = 'focus3d_v2_projects_meta';
const SCENE_PREFIX = 'focus3d_v2_scene_';
const REVISIONS_PREFIX = 'focus3d_v2_revisions_';
const MAX_REVISIONS = 20;

export interface ProjectRevisionSnapshot {
  revisionId: string;
  revision: number;
  savedAt: string;
  projectName: string;
  objectCount: number;
  note?: string;
  scene: SceneState;
}

function readRevisions(projectId: string): ProjectRevisionSnapshot[] {
  try {
    const raw = localStorage.getItem(REVISIONS_PREFIX + projectId);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ProjectRevisionSnapshot[]) : [];
  } catch {
    return [];
  }
}

function appendRevisionSnapshot(
  projectId: string,
  snapshot: ProjectRevisionSnapshot,
): { saved: boolean; warning?: string } {
  const existing = readRevisions(projectId);
  const next = [snapshot, ...existing].slice(0, MAX_REVISIONS);
  try {
    localStorage.setItem(REVISIONS_PREFIX + projectId, JSON.stringify(next));
    return { saved: true };
  } catch {
    // Quota guard: keep fewer revisions if storage is tight
    try {
      localStorage.setItem(REVISIONS_PREFIX + projectId, JSON.stringify(next.slice(0, 5)));
      return {
        saved: true,
        warning: 'พื้นที่เบราว์เซอร์ใกล้เต็ม — ลดจำนวนประวัติที่เก็บเป็น 5 เวอร์ชันล่าสุด',
      };
    } catch {
      return {
        saved: false,
        warning:
          'พื้นที่ localStorage เต็ม — บันทึกฉากล่าสุดแล้ว แต่ไม่สามารถเก็บ Revision Snapshot เพิ่มได้ (แนะนำ Export JSON สำรอง)',
      };
    }
  }
}

const SEED_PROJECTS: Array<{ meta: StoredProjectMeta; scene: SceneState }> = [
  {
    meta: {
      projectId: SAMPLE_BOOTH_FIXTURE.projectId,
      projectName: SAMPLE_BOOTH_FIXTURE.projectName,
      workspace: 'booth',
      ownerEmail: 'owner@example.com',
      role: 'owner',
      revision: 1,
      updatedAt: '2026-12-26T10:00:00.000Z',
    },
    scene: { ...SAMPLE_BOOTH_FIXTURE, workspace: 'booth' },
  },
  {
    meta: {
      projectId: '00000000-0000-4000-8000-000000000004',
      projectName: 'HC8010 Cookie Jar (80×100 mm)',
      workspace: 'packaging',
      ownerEmail: 'owner@example.com',
      role: 'owner',
      revision: 1,
      updatedAt: '2026-12-26T09:30:00.000Z',
    },
    scene: {
      version: 2,
      projectId: '00000000-0000-4000-8000-000000000004',
      revision: 1,
      workspace: 'packaging',
      unit: 'meter',
      axes: 'y-up-right-handed',
      projectName: 'HC8010 Cookie Jar (80×100 mm)',
      floor: { width: 0.4, depth: 0.4, color: '#e2e8f0' },
      objects: [
        {
          id: 'jar-body-1',
          partId: 'PKG-HC8010-BODY',
          name: 'Jar Body (Ø80×100mm)',
          kind: 'cylinder',
          position: { x: 0, y: 0.05, z: 0 },
          rotation: { x: 0, y: 0, z: 0 },
          scale: { x: 0.08, y: 0.1, z: 0.08 },
          color: '#e0f2fe',
          material: 'Clear PET',
          finish: 'clear',
          qty: 1,
        },
        {
          id: 'jar-lid-1',
          partId: 'PKG-HC8010-LID',
          name: 'Screw Lid (Ø82mm)',
          kind: 'cylinder',
          position: { x: 0, y: 0.106, z: 0 },
          rotation: { x: 0, y: 0, z: 0 },
          scale: { x: 0.082, y: 0.015, z: 0.082 },
          color: '#ffffff',
          material: 'PP White',
          finish: 'glossy',
          qty: 1,
        },
      ],
      assets: [],
      updatedAt: '2026-12-26T09:30:00.000Z',
    },
  },
  {
    meta: {
      projectId: '00000000-0000-4000-8000-000000000002',
      projectName: 'Demo — Main Hall (Shared)',
      ownerEmail: 'team@example.com',
      role: 'editor',
      revision: 3,
      updatedAt: '2026-12-25T16:30:00.000Z',
    },
    scene: {
      ...SAMPLE_BOOTH_FIXTURE,
      projectId: '00000000-0000-4000-8000-000000000002',
      projectName: 'Demo — Main Hall (Shared)',
      revision: 3,
      floor: { width: 12, depth: 6, color: '#e2e8f0' },
      updatedAt: '2026-12-25T16:30:00.000Z',
    },
  },
  {
    meta: {
      projectId: '00000000-0000-4000-8000-000000000003',
      projectName: 'Client Preview — Foyer Booth',
      ownerEmail: 'director@example.com',
      role: 'viewer',
      revision: 2,
      updatedAt: '2026-12-24T09:15:00.000Z',
    },
    scene: {
      ...SAMPLE_BOOTH_FIXTURE,
      projectId: '00000000-0000-4000-8000-000000000003',
      projectName: 'Client Preview — Foyer Booth',
      revision: 2,
      floor: { width: 8, depth: 4, color: '#e2e8f0' },
      updatedAt: '2026-12-24T09:15:00.000Z',
    },
  },
];

function readMetaList(): StoredProjectMeta[] {
  try {
    const raw = localStorage.getItem(META_KEY);
    if (!raw) {
      const initial = SEED_PROJECTS.map((p) => {
        localStorage.setItem(SCENE_PREFIX + p.meta.projectId, JSON.stringify(p.scene));
        return p.meta;
      });
      localStorage.setItem(META_KEY, JSON.stringify(initial));
      return initial;
    }
    const parsed = JSON.parse(raw) as StoredProjectMeta[];
    let changed = false;
    for (const seed of SEED_PROJECTS) {
      if (!parsed.some((p) => p.projectId === seed.meta.projectId)) {
        localStorage.setItem(SCENE_PREFIX + seed.meta.projectId, JSON.stringify(seed.scene));
        parsed.push(seed.meta);
        changed = true;
      }
    }
    if (changed) {
      localStorage.setItem(META_KEY, JSON.stringify(parsed));
    }
    return parsed;
  } catch {
    return SEED_PROJECTS.map((p) => p.meta);
  }
}

function writeMetaList(list: StoredProjectMeta[]): void {
  localStorage.setItem(META_KEY, JSON.stringify(list));
}

export class LocalProjectStorageAdapter implements ProjectStorageAdapter {
  async listProjects(): Promise<StoredProjectMeta[]> {
    return readMetaList();
  }

  async loadProject(projectId: string): Promise<SceneState> {
    const raw = localStorage.getItem(SCENE_PREFIX + projectId);
    if (!raw) {
      const seed = SEED_PROJECTS.find((p) => p.meta.projectId === projectId);
      if (seed) return structuredClone(seed.scene);
      throw new Error(`ไม่พบข้อมูลโปรเจกต์ (${projectId})`);
    }
    return JSON.parse(raw) as SceneState;
  }

  async saveProject(
    scene: SceneState,
    expectedRevision: number,
  ): Promise<{ revision: number; warning?: string }> {
    const list = readMetaList();
    const idx = list.findIndex((m) => m.projectId === scene.projectId);
    if (idx >= 0 && list[idx].revision !== expectedRevision) {
      throw new Error('Revision conflict (409): โปรเจกต์ถูกแก้ไขจากที่อื่นแล้ว');
    }

    const nextRevision = expectedRevision + 1;
    const now = new Date().toISOString();
    const updatedScene: SceneState = {
      ...scene,
      revision: nextRevision,
      updatedAt: now,
    };

    const sceneKey = SCENE_PREFIX + scene.projectId;
    const prevSceneRaw = localStorage.getItem(sceneKey);

    try {
      localStorage.setItem(sceneKey, JSON.stringify(updatedScene));

      if (idx >= 0) {
        list[idx] = {
          ...list[idx],
          projectName: scene.projectName,
          revision: nextRevision,
          updatedAt: now,
        };
      } else {
        list.unshift({
          projectId: scene.projectId,
          projectName: scene.projectName,
          ownerEmail: 'owner@example.com',
          role: 'owner',
          revision: nextRevision,
          updatedAt: now,
        });
      }
      writeMetaList(list);
    } catch (err) {
      // Roll back scene write if metadata write failed so scene and metadata stay consistent
      try {
        if (prevSceneRaw !== null) {
          localStorage.setItem(sceneKey, prevSceneRaw);
        } else {
          localStorage.removeItem(sceneKey);
        }
      } catch {
        // ignore rollback error
      }
      throw new Error(
        err instanceof Error
          ? `ไม่สามารถบันทึกโปรเจกต์ลงเครื่องได้ (${err.message})`
          : 'ไม่สามารถบันทึกโปรเจกต์ลงเครื่องได้ (พื้นที่จัดเก็บเต็ม)',
      );
    }

    const snapResult = appendRevisionSnapshot(scene.projectId, {
      revisionId: `rev-${nextRevision}-${Date.now()}`,
      revision: nextRevision,
      savedAt: now,
      projectName: scene.projectName,
      objectCount: scene.objects.length,
      scene: structuredClone(updatedScene),
    });

    return { revision: nextRevision, warning: snapResult.warning };
  }

  listRevisions(projectId: string): ProjectRevisionSnapshot[] {
    return readRevisions(projectId);
  }

  async restoreRevisionAsNew(projectId: string, revisionId: string): Promise<SceneState> {
    const revisions = readRevisions(projectId);
    const target = revisions.find((r) => r.revisionId === revisionId);
    if (!target) {
      throw new Error('ไม่พบเวอร์ชันที่ต้องการกู้คืน');
    }
    const list = readMetaList();
    const meta = list.find((m) => m.projectId === projectId);
    const currentRevision = meta?.revision ?? target.revision;
    const restoredScene: SceneState = {
      ...structuredClone(target.scene),
      projectId,
    };
    const { revision } = await this.saveProject(restoredScene, currentRevision);
    return { ...restoredScene, revision };
  }

  async createProject(name: string, workspace: WorkspaceKind = 'booth'): Promise<SceneState> {
    const projectId = crypto.randomUUID();
    const now = new Date().toISOString();
    const isPackaging = workspace === 'packaging';
    const baseScene: SceneState = isPackaging
      ? {
          version: 2,
          projectId,
          revision: 1,
          workspace: 'packaging',
          unit: 'meter',
          axes: 'y-up-right-handed',
          projectName: name.trim() || 'Untitled Packaging',
          floor: { width: 0.4, depth: 0.4, color: '#e2e8f0' },
          objects: [
            {
              id: `pkg-${Date.now()}`,
              partId: 'PKG-001',
              name: 'Box (80×100×80mm)',
              kind: 'box',
              position: { x: 0, y: 0.05, z: 0 },
              rotation: { x: 0, y: 0, z: 0 },
              scale: { x: 0.08, y: 0.1, z: 0.08 },
              color: '#f8fafc',
              material: 'Art Card 350gsm',
              qty: 1,
            },
          ],
          assets: [],
          updatedAt: now,
        }
      : {
          ...structuredClone(SAMPLE_BOOTH_FIXTURE),
          projectId,
          workspace: 'booth',
          projectName: name.trim() || 'Untitled Booth',
          revision: 1,
          updatedAt: now,
        };

    localStorage.setItem(SCENE_PREFIX + projectId, JSON.stringify(baseScene));

    const list = readMetaList();
    list.unshift({
      projectId,
      projectName: baseScene.projectName,
      workspace,
      ownerEmail: 'owner@example.com',
      role: 'owner',
      revision: 1,
      updatedAt: now,
    });
    writeMetaList(list);
    return baseScene;
  }

  async renameProject(projectId: string, newName: string): Promise<void> {
    const trimmed = newName.trim();
    if (!trimmed) return;
    const list = readMetaList().map((m) =>
      m.projectId === projectId
        ? { ...m, projectName: trimmed, updatedAt: new Date().toISOString() }
        : m,
    );
    writeMetaList(list);

    const raw = localStorage.getItem(SCENE_PREFIX + projectId);
    if (raw) {
      const scene = JSON.parse(raw) as SceneState;
      scene.projectName = trimmed;
      localStorage.setItem(SCENE_PREFIX + projectId, JSON.stringify(scene));
    }
  }

  async duplicateProject(projectId: string): Promise<void> {
    const source = await this.loadProject(projectId);
    const copyId = crypto.randomUUID();
    const now = new Date().toISOString();
    const copyScene: SceneState = {
      ...structuredClone(source),
      projectId: copyId,
      projectName: `${source.projectName} (Copy)`,
      revision: 1,
      updatedAt: now,
    };
    localStorage.setItem(SCENE_PREFIX + copyId, JSON.stringify(copyScene));

    const list = readMetaList();
    list.unshift({
      projectId: copyId,
      projectName: copyScene.projectName,
      ownerEmail: 'owner@example.com',
      role: 'owner',
      revision: 1,
      updatedAt: now,
    });
    writeMetaList(list);
  }

  async setArchived(projectId: string, archived: boolean): Promise<void> {
    const list = readMetaList().map((m) =>
      m.projectId === projectId ? { ...m, archived } : m,
    );
    writeMetaList(list);
  }
}

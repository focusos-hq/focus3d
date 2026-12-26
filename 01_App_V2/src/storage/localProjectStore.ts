import { SAMPLE_BOOTH_FIXTURE } from '../fixtures/sampleBooth';
import type { ProjectStorageAdapter, ProjectSummary } from '../types/contracts';
import type { SceneState } from '../types/scene';

export interface StoredProjectMeta extends ProjectSummary {
  archived?: boolean;
}

const META_KEY = 'focus3d_v2_projects_meta';
const SCENE_PREFIX = 'focus3d_v2_scene_';

const SEED_PROJECTS: Array<{ meta: StoredProjectMeta; scene: SceneState }> = [
  {
    meta: {
      projectId: SAMPLE_BOOTH_FIXTURE.projectId,
      projectName: SAMPLE_BOOTH_FIXTURE.projectName,
      ownerEmail: 'owner@example.com',
      role: 'owner',
      revision: 1,
      updatedAt: '2026-12-26T10:00:00.000Z',
    },
    scene: SAMPLE_BOOTH_FIXTURE,
  },
  {
    meta: {
      projectId: '00000000-0000-4000-8000-000000000002',
      projectName: 'RISE Index 2026 — Main Hall (Shared)',
      ownerEmail: 'team@example.com',
      role: 'editor',
      revision: 3,
      updatedAt: '2026-12-25T16:30:00.000Z',
    },
    scene: {
      ...SAMPLE_BOOTH_FIXTURE,
      projectId: '00000000-0000-4000-8000-000000000002',
      projectName: 'RISE Index 2026 — Main Hall (Shared)',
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
    return JSON.parse(raw) as StoredProjectMeta[];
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

  async saveProject(scene: SceneState, expectedRevision: number): Promise<{ revision: number }> {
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

    localStorage.setItem(SCENE_PREFIX + scene.projectId, JSON.stringify(updatedScene));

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
    return { revision: nextRevision };
  }

  async createProject(name: string): Promise<SceneState> {
    const projectId = crypto.randomUUID();
    const now = new Date().toISOString();
    const scene: SceneState = {
      ...structuredClone(SAMPLE_BOOTH_FIXTURE),
      projectId,
      projectName: name.trim() || 'Untitled Booth',
      revision: 1,
      updatedAt: now,
    };
    localStorage.setItem(SCENE_PREFIX + projectId, JSON.stringify(scene));

    const list = readMetaList();
    list.unshift({
      projectId,
      projectName: scene.projectName,
      ownerEmail: 'owner@example.com',
      role: 'owner',
      revision: 1,
      updatedAt: now,
    });
    writeMetaList(list);
    return scene;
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

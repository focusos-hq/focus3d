import type { SceneState } from './scene';

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  avatarUrl?: string;
}

export interface ProjectSummary {
  projectId: string;
  projectName: string;
  ownerEmail: string;
  role: 'owner' | 'editor' | 'viewer';
  revision: number;
  updatedAt: string;
  driveFileId?: string;
}

export interface AuthAdapter {
  getCurrentUser(): Promise<UserProfile | null>;
  signInWithGoogle(): Promise<UserProfile>;
  signOut(): Promise<void>;
}

export interface ProjectStorageAdapter {
  listProjects(): Promise<ProjectSummary[]>;
  loadProject(projectId: string): Promise<SceneState>;
  saveProject(scene: SceneState, expectedRevision: number): Promise<{ revision: number }>;
}

export const mockAuthAdapter: AuthAdapter = {
  async getCurrentUser() {
    return { id: 'local-dev', email: 'dev@local', name: 'Local Developer' };
  },
  async signInWithGoogle() {
    return { id: 'local-dev', email: 'dev@local', name: 'Local Developer' };
  },
  async signOut() {},
};

export const mockStorageAdapter: ProjectStorageAdapter = {
  async listProjects() {
    return [];
  },
  async loadProject() {
    throw new Error('Mock storage: no remote project loaded');
  },
  async saveProject(scene, expectedRevision) {
    if (scene.revision !== expectedRevision) {
      throw new Error('Revision conflict (409)');
    }
    return { revision: expectedRevision + 1 };
  },
};

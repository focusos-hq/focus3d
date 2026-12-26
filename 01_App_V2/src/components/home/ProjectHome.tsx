import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Copy,
  Edit3,
  FolderOpen,
  Plus,
  RotateCcw,
  Search,
  Users,
} from 'lucide-react';
import type { LocalProjectStorageAdapter, StoredProjectMeta } from '../../storage/localProjectStore';
import type { SceneState, WorkspaceKind } from '../../types/scene';

type HomeFilter = 'my' | 'shared' | 'archived';
type SortBy = 'updated' | 'name';

interface ProjectHomeProps {
  storage: LocalProjectStorageAdapter;
  activeProjectId: string;
  onOpenScene: (scene: SceneState, role: StoredProjectMeta['role']) => void;
}

export function ProjectHome({ storage, activeProjectId, onOpenScene }: ProjectHomeProps) {
  const [projects, setProjects] = useState<StoredProjectMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<HomeFilter>('my');
  const [sortBy, setSortBy] = useState<SortBy>('updated');
  const [search, setSearch] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await storage.listProjects();
      setProjects(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'โหลดรายการโปรเจกต์ไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  }, [storage]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const visibleProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = projects.filter((p) => {
      if (filter === 'archived') return Boolean(p.archived);
      if (p.archived) return false;
      if (filter === 'my') return p.role === 'owner';
      return p.role !== 'owner';
    });

    const searched = q
      ? filtered.filter(
          (p) =>
            p.projectName.toLowerCase().includes(q) ||
            p.ownerEmail.toLowerCase().includes(q),
        )
      : filtered;

    return [...searched].sort((a, b) => {
      if (sortBy === 'name') return a.projectName.localeCompare(b.projectName);
      return b.updatedAt.localeCompare(a.updatedAt);
    });
  }, [projects, filter, sortBy, search]);

  const handleCreate = async (workspace: WorkspaceKind = 'booth') => {
    const defaultName = workspace === 'packaging' ? 'New Packaging (mm)' : 'New Booth Project';
    const name = window.prompt(
      workspace === 'packaging' ? 'ชื่อโปรเจกต์ Packaging ใหม่:' : 'ชื่อโปรเจกต์ Booth ใหม่:',
      defaultName,
    );
    if (name === null) return;
    const created = await storage.createProject(name, workspace);
    await refresh();
    onOpenScene(created, 'owner');
  };

  const handleOpen = async (projectId: string, role: StoredProjectMeta['role']) => {
    try {
      const loaded = await storage.loadProject(projectId);
      onOpenScene(loaded, role);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'เปิดโปรเจกต์ไม่สำเร็จ');
    }
  };

  const handleRename = async (p: StoredProjectMeta) => {
    const next = window.prompt('เปลี่ยนชื่อโปรเจกต์:', p.projectName);
    if (!next || next.trim() === p.projectName) return;
    await storage.renameProject(p.projectId, next);
    await refresh();
  };

  const handleDuplicate = async (projectId: string) => {
    await storage.duplicateProject(projectId);
    await refresh();
  };

  const handleArchiveToggle = async (p: StoredProjectMeta) => {
    await storage.setArchived(p.projectId, !p.archived);
    await refresh();
  };

  return (
    <div className="home-container">
      <div className="home-inner">
        <div className="home-header">
          <div>
            <h1>Project Home</h1>
            <p className="home-subtitle">
              โปรเจกต์ในเครื่อง
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="primary-btn" onClick={() => void handleCreate('booth')}>
              <Plus size={15} />
              <span>New Booth (m)</span>
            </button>
            <button
              type="button"
              className="header-btn"
              onClick={() => void handleCreate('packaging')}
            >
              <Plus size={15} />
              <span>New Packaging (mm)</span>
            </button>
          </div>
        </div>

        <div className="home-toolbar">
          <div className="home-tabs">
            <button
              type="button"
              className={`mode-tab ${filter === 'my' ? 'is-active' : ''}`}
              onClick={() => setFilter('my')}
            >
              <FolderOpen size={14} />
              <span>My Projects</span>
            </button>
            <button
              type="button"
              className={`mode-tab ${filter === 'shared' ? 'is-active' : ''}`}
              onClick={() => setFilter('shared')}
            >
              <Users size={14} />
              <span>Shared Projects</span>
            </button>
            <button
              type="button"
              className={`mode-tab ${filter === 'archived' ? 'is-active' : ''}`}
              onClick={() => setFilter('archived')}
            >
              <Archive size={14} />
              <span>Archived</span>
            </button>
          </div>

          <div className="home-controls">
            <div className="search-box">
              <Search size={14} />
              <input
                placeholder="ค้นหาชื่อโปรเจกต์..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <select
              className="sort-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortBy)}
              aria-label="Sort projects"
            >
              <option value="updated">อัปเดตล่าสุด</option>
              <option value="name">ชื่อ A–Z</option>
            </select>
          </div>
        </div>

        {error && (
          <div className="error-banner" style={{ borderRadius: 8, marginBottom: 12 }}>
            <span>{error}</span>
            <button type="button" onClick={() => void refresh()}>
              ลองใหม่
            </button>
          </div>
        )}

        {loading ? (
          <div className="home-empty">กำลังโหลดรายการโปรเจกต์...</div>
        ) : visibleProjects.length === 0 ? (
          <div className="home-empty">
            {search.trim() ? (
              <>
                <p>ไม่พบโปรเจกต์ที่ตรงกับ &ldquo;{search}&rdquo;</p>
                <button type="button" className="header-btn" onClick={() => setSearch('')}>
                  ล้างคำค้นหา
                </button>
              </>
            ) : (
              <>
                <p>ไม่พบโปรเจกต์ในหมวดนี้</p>
                {filter === 'my' && (
                  <button type="button" className="primary-btn" onClick={() => void handleCreate('booth')}>
                    <Plus size={15} />
                    <span>สร้างโปรเจกต์แรก</span>
                  </button>
                )}
              </>
            )}
          </div>
        ) : (
          <div className="project-grid">
            {visibleProjects.map((p) => {
              const isActive = p.projectId === activeProjectId;
              return (
                <div key={p.projectId} className={`project-card ${isActive ? 'is-active' : ''}`}>
                  <div className="project-card-top">
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      <span className={`role-pill role-${p.role}`}>{p.role}</span>
                      <span className="workspace-pill">
                        {p.workspace === 'packaging' ? 'Packaging (mm)' : 'Booth (m)'}
                      </span>
                    </div>
                    <span className="rev-label">rev {p.revision}</span>
                  </div>
                  <h3 className="project-card-title">{p.projectName}</h3>
                  <div className="project-card-meta">
                    <span>{p.ownerEmail}</span>
                    <span>{new Date(p.updatedAt).toLocaleDateString('th-TH')}</span>
                  </div>
                <div className="project-card-actions">
                    <button
                      type="button"
                      className="primary-btn"
                      onClick={() => void handleOpen(p.projectId, p.role)}
                    >
                      {isActive
                        ? 'กำลังเปิดอยู่'
                        : p.role === 'viewer'
                          ? 'เปิดดู (View only)'
                          : 'เปิดแก้ไข'}
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => void handleRename(p)}
                      title="Rename"
                    >
                      <Edit3 size={14} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => void handleDuplicate(p.projectId)}
                      title="Duplicate"
                    >
                      <Copy size={14} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => void handleArchiveToggle(p)}
                      title={p.archived ? 'Restore' : 'Archive'}
                    >
                      {p.archived ? <RotateCcw size={14} /> : <Archive size={14} />}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

import { ArrowLeft, ArrowRight, ChevronRight, FolderOpen, PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen } from 'lucide-react';

interface EditorBreadcrumbsProps {
  projectName: string;
  modeLabel: string;
  selectedName: string | null;
  leftOpen: boolean;
  rightOpen: boolean;
  canBack: boolean;
  canForward: boolean;
  onGoProjects: () => void;
  onNavBack: () => void;
  onNavForward: () => void;
  onToggleLeft: () => void;
  onToggleRight: () => void;
}

export function EditorBreadcrumbs({
  projectName,
  modeLabel,
  selectedName,
  leftOpen,
  rightOpen,
  canBack,
  canForward,
  onGoProjects,
  onNavBack,
  onNavForward,
  onToggleLeft,
  onToggleRight,
}: EditorBreadcrumbsProps) {
  return (
    <div className="editor-subbar">
      <div className="subbar-left">
        <button
          type="button"
          className="subbar-back-btn"
          onClick={onGoProjects}
          title="Back to Projects"
        >
          <ArrowLeft size={14} />
          <span>Projects</span>
        </button>

        <div className="subbar-nav-group" role="group" aria-label="Mode history">
          <button
            type="button"
            className="subbar-icon-btn"
            onClick={onNavBack}
            disabled={!canBack}
            title="ย้อนกลับหน้าก่อนหน้า"
          >
            <ArrowLeft size={14} />
          </button>
          <button
            type="button"
            className="subbar-icon-btn"
            onClick={onNavForward}
            disabled={!canForward}
            title="ไปหน้าถัดไป"
          >
            <ArrowRight size={14} />
          </button>
        </div>

        <button
          type="button"
          className="subbar-icon-btn"
          onClick={onToggleLeft}
          title={leftOpen ? 'ซ่อนแถบซ้าย ([)' : 'แสดงแถบซ้าย ([)'}
          aria-expanded={leftOpen}
        >
          {leftOpen ? <PanelLeftClose size={15} /> : <PanelLeftOpen size={15} />}
        </button>

        <nav className="breadcrumbs" aria-label="Breadcrumb">
          <button type="button" className="crumb-link" onClick={onGoProjects}>
            <FolderOpen size={12} style={{ marginRight: 4, verticalAlign: '-1px' }} />
            Projects
          </button>
          <ChevronRight size={13} className="crumb-sep" />
          <span className="crumb-current">{projectName}</span>
          <ChevronRight size={13} className="crumb-sep" />
          <span className="crumb-mode">{modeLabel}</span>
          {selectedName && (
            <>
              <ChevronRight size={13} className="crumb-sep" />
              <span className="crumb-selected">{selectedName}</span>
            </>
          )}
        </nav>
      </div>

      <button
        type="button"
        className="subbar-icon-btn"
        onClick={onToggleRight}
        title={rightOpen ? 'ซ่อน Inspector (])' : 'แสดง Inspector (])'}
        aria-expanded={rightOpen}
      >
        {rightOpen ? <PanelRightClose size={15} /> : <PanelRightOpen size={15} />}
      </button>
    </div>
  );
}

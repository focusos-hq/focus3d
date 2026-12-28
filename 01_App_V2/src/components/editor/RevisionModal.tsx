import { Download, History, RotateCcw, X } from 'lucide-react';
import type { ProjectRevisionSnapshot } from '../../storage/localProjectStore';

interface RevisionModalProps {
  open: boolean;
  projectName: string;
  revisions: ProjectRevisionSnapshot[];
  isReadOnly: boolean;
  onClose: () => void;
  onDownloadJson: (snap: ProjectRevisionSnapshot) => void;
  onRestore: (snap: ProjectRevisionSnapshot) => void;
}

export function RevisionModal({
  open,
  projectName,
  revisions,
  isReadOnly,
  onClose,
  onDownloadJson,
  onRestore,
}: RevisionModalProps) {
  if (!open) return null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="rev-modal-title">
      <div className="modal-card" style={{ maxWidth: 520, width: '100%' }}>
        <div className="modal-header">
          <h3 id="rev-modal-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <History size={17} />
            <span>Revision History — {projectName}</span>
          </h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={15} />
          </button>
        </div>

        <p className="modal-desc" style={{ marginBottom: 12 }}>
          กู้คืนเวอร์ชันก่อนหน้าเป็น Revision ใหม่โดยไม่ทับประวัติเดิม หรือดาวน์โหลด JSON สำรองไว้ (เก็บสูงสุด 20 เวอร์ชันล่าสุดต่อโปรเจกต์; ไฟล์ JSON ไม่ได้ฝังรูป/GLB ควรเก็บไฟล์ต้นฉบับแยกไว้ด้วย)
        </p>

        {revisions.length === 0 ? (
          <div className="home-empty" style={{ padding: '20px 12px' }}>
            ยังไม่มีประวัติการบันทึก — กดปุ่ม Save เพื่อสร้าง Revision แรก
          </div>
        ) : (
          <div className="shortcut-list" style={{ maxHeight: 300, overflowY: 'auto', gap: 8 }}>
            {revisions.map((snap) => (
              <div
                key={snap.revisionId}
                className="shortcut-row"
                style={{
                  padding: '8px 10px',
                  borderRadius: 12,
                  border: '1px solid #e2e8f0',
                  background: '#f8fafc',
                }}
              >
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13, color: '#0f172a' }}>
                    v{snap.revision} · {snap.projectName}
                  </div>
                  <div style={{ fontSize: 11, color: '#64748b' }}>
                    {new Date(snap.savedAt).toLocaleString('th-TH')} · {snap.objectCount} objects
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="mini-action-btn"
                    onClick={() => onDownloadJson(snap)}
                    title="ดาวน์โหลด JSON สำรอง"
                  >
                    <Download size={12} style={{ marginRight: 4, verticalAlign: '-1px' }} />
                    JSON
                  </button>
                  <button
                    type="button"
                    className="mini-action-btn"
                    disabled={isReadOnly}
                    onClick={() => onRestore(snap)}
                    title={isReadOnly ? 'โหมดอ่านอย่างเดียว' : 'กู้คืนเป็น Revision ใหม่'}
                  >
                    <RotateCcw size={12} style={{ marginRight: 4, verticalAlign: '-1px' }} />
                    Restore
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="modal-actions" style={{ marginTop: 14 }}>
          <button type="button" className="header-btn" onClick={onClose}>
            ปิด
          </button>
        </div>
      </div>
    </div>
  );
}

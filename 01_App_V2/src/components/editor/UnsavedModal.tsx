import { AlertTriangle } from 'lucide-react';

interface UnsavedModalProps {
  open: boolean;
  projectName: string;
  onSaveAndLeave: () => void;
  onDiscardAndLeave: () => void;
  onCancel: () => void;
}

export function UnsavedModal({
  open,
  projectName,
  onSaveAndLeave,
  onDiscardAndLeave,
  onCancel,
}: UnsavedModalProps) {
  if (!open) return null;
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Unsaved Changes">
      <div className="modal-card">
        <div className="modal-header">
          <h3 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertTriangle size={18} color="#d97706" />
            มีการแก้ไขที่ยังไม่ได้บันทึก
          </h3>
        </div>
        <p className="modal-desc">
          โปรเจกต์ <strong>{projectName}</strong> มีการเปลี่ยนแปลงที่ยังไม่ได้บันทึก
          ต้องการบันทึกก่อนกลับหน้า Projects หรือไม่?
        </p>
        <div className="modal-actions">
          <button type="button" className="header-btn" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="header-btn danger-btn" onClick={onDiscardAndLeave}>
            Discard
          </button>
          <button type="button" className="header-btn primary-btn" onClick={onSaveAndLeave}>
            Save & Leave
          </button>
        </div>
      </div>
    </div>
  );
}

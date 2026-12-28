import { X } from 'lucide-react';

interface ShortcutModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUTS = [
  { key: 'V', desc: 'Select tool (เลือกวัตถุ)' },
  { key: 'B / Shift+Drag', desc: 'Box Select (ลากเมาส์คลุมเลือกหลายชิ้น)' },
  { key: 'W', desc: 'Move gizmo (ย้ายตำแหน่ง)' },
  { key: 'E', desc: 'Rotate gizmo (หมุนวัตถุ)' },
  { key: 'R', desc: 'Scale gizmo (ปรับขนาด)' },
  { key: 'F', desc: 'Focus Selected / Fit All (โฟกัสวัตถุ)' },
  { key: 'Cmd / Ctrl + Z', desc: 'Undo (ย้อนกลับการแก้ไข)' },
  { key: 'Cmd / Ctrl + Shift + Z', desc: 'Redo (ทำซ้ำ)' },
  { key: 'Cmd / Ctrl + D', desc: 'Duplicate selected (ทำสำเนา)' },
  { key: 'Delete / Backspace', desc: 'Delete selected (ลบวัตถุที่เลือก)' },
  { key: '[ / ]', desc: 'Toggle Left / Right panels (ซ่อน-แสดงแถบ)' },
  { key: 'Esc', desc: 'Exit Preview / Modal / Isolate / Reset to Select' },
  { key: '?', desc: 'Open / Close Shortcut Guide' },
];

export function ShortcutModal({ open, onClose }: ShortcutModalProps) {
  if (!open) return null;
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Keyboard Shortcuts">
      <div className="modal-card">
        <div className="modal-header">
          <h3>Keyboard Shortcuts (Mac / Windows)</h3>
          <button type="button" className="subbar-icon-btn" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>
        <div className="shortcut-list">
          {SHORTCUTS.map((item) => (
            <div key={item.key} className="shortcut-row">
              <kbd className="shortcut-kbd">{item.key}</kbd>
              <span>{item.desc}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

import { useRef, useState } from 'react';
import { AlertTriangle, Image as ImageIcon, RefreshCw, Trash2 } from 'lucide-react';
import type { AssetStore } from './assetStore';
import type { ArtworkFitMode, ArtworkSlotSpec } from '../types/scene';

interface ArtworkInspectorProps {
  artworks?: {
    body?: ArtworkSlotSpec;
    lid?: ArtworkSlotSpec;
  };
  assetStore: AssetStore;
  disabled: boolean;
  onAssignSlot: (
    slot: 'body' | 'lid',
    file: File,
    aspectRatio: number,
  ) => Promise<void>;
  onUpdateSlot: (slot: 'body' | 'lid', patch: Partial<ArtworkSlotSpec>) => void;
  onRemoveSlot: (slot: 'body' | 'lid') => void;
}

function readImageAspectRatio(file: File): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const ratio = img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : 1;
      URL.revokeObjectURL(url);
      resolve(Math.round(ratio * 1000) / 1000);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(1);
    };
    img.src = url;
  });
}

export function ArtworkInspector({
  artworks,
  assetStore,
  disabled,
  onAssignSlot,
  onUpdateSlot,
  onRemoveSlot,
}: ArtworkInspectorProps) {
  const bodyInputRef = useRef<HTMLInputElement | null>(null);
  const lidInputRef = useRef<HTMLInputElement | null>(null);
  const [ratioWarning, setRatioWarning] = useState<string | null>(null);

  const handleFilePick = async (
    slot: 'body' | 'lid',
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const newRatio = await readImageAspectRatio(file);
    const existingRatio = artworks?.[slot]?.aspectRatio;
    if (existingRatio && Math.abs(newRatio - existingRatio) / existingRatio > 0.1) {
      setRatioWarning(
        `สัดส่วนภาพใหม่ (${newRatio.toFixed(2)}) ต่างจากภาพเดิม (${existingRatio.toFixed(2)}) — เลือก Fit/Fill ด้านล่างได้`,
      );
    } else {
      setRatioWarning(null);
    }
    await onAssignSlot(slot, file, newRatio);
  };

  const renderSlot = (
    slot: 'body' | 'lid',
    title: string,
    inputRef: React.RefObject<HTMLInputElement>,
  ) => {
    const spec = artworks?.[slot];
    const thumbUrl = spec ? assetStore.getObjectUrl(spec.assetRef) : undefined;

    return (
      <div className="artwork-slot-card">
        <input
          ref={inputRef}
          type="file"
          accept=".png,.jpg,.jpeg,.webp"
          style={{ display: 'none' }}
          onChange={(e) => void handleFilePick(slot, e)}
        />
        <div className="panel-header-row" style={{ marginBottom: 6 }}>
          <span className="artwork-slot-title">{title}</span>
          <div style={{ display: 'flex', gap: 4 }}>
            <button
              type="button"
              className="mini-action-btn"
              disabled={disabled}
              onClick={() => inputRef.current?.click()}
            >
              {spec ? (
                <>
                  <RefreshCw size={11} style={{ marginRight: 3, verticalAlign: '-1px' }} />
                  Replace
                </>
              ) : (
                <>
                  <ImageIcon size={11} style={{ marginRight: 3, verticalAlign: '-1px' }} />
                  Upload
                </>
              )}
            </button>
            {spec && (
              <button
                type="button"
                className="icon-danger-btn"
                disabled={disabled}
                onClick={() => onRemoveSlot(slot)}
                title="Remove artwork"
              >
                <Trash2 size={12} />
              </button>
            )}
          </div>
        </div>

        {spec && (
          <>
            {thumbUrl && (
              <div className="artwork-thumb">
                <img src={thumbUrl} alt={`${title} thumbnail`} />
              </div>
            )}

            <div className="floor-inputs" style={{ marginTop: 6 }}>
              <label className="axis-field">
                <span>OFFSET X</span>
                <input
                  type="number"
                  step={0.05}
                  disabled={disabled}
                  value={spec.offsetX ?? 0}
                  onChange={(e) =>
                    onUpdateSlot(slot, { offsetX: Number(e.target.value) || 0 })
                  }
                />
              </label>
              <label className="axis-field">
                <span>OFFSET Y</span>
                <input
                  type="number"
                  step={0.05}
                  disabled={disabled}
                  value={spec.offsetY ?? 0}
                  onChange={(e) =>
                    onUpdateSlot(slot, { offsetY: Number(e.target.value) || 0 })
                  }
                />
              </label>
            </div>

            <div className="floor-inputs" style={{ marginTop: 6 }}>
              <label className="axis-field">
                <span>ROT (°)</span>
                <input
                  type="number"
                  step={5}
                  disabled={disabled}
                  value={spec.rotationDeg ?? 0}
                  onChange={(e) =>
                    onUpdateSlot(slot, { rotationDeg: Number(e.target.value) || 0 })
                  }
                />
              </label>
              {slot === 'body' ? (
                <label className="axis-field">
                  <span>SEAM (°)</span>
                  <input
                    type="number"
                    step={15}
                    disabled={disabled}
                    value={spec.seamDeg ?? 0}
                    onChange={(e) =>
                      onUpdateSlot(slot, { seamDeg: Number(e.target.value) || 0 })
                    }
                  />
                </label>
              ) : (
                <label className="axis-field">
                  <span>FIT MODE</span>
                  <select
                    className="sort-select"
                    style={{ padding: '4px 6px', fontSize: 11 }}
                    disabled={disabled}
                    value={spec.fitMode ?? 'fit'}
                    onChange={(e) =>
                      onUpdateSlot(slot, { fitMode: e.target.value as ArtworkFitMode })
                    }
                  >
                    <option value="fit">Fit</option>
                    <option value="fill">Fill</option>
                  </select>
                </label>
              )}
            </div>
          </>
        )}
      </div>
    );
  };

  return (
    <div style={{ marginTop: 10 }}>
      <div className="spec-divider" />
      <div className="panel-title">Smart Mockup Artwork</div>
      {ratioWarning && (
        <div className="parts-warning" style={{ marginBottom: 8 }}>
          <AlertTriangle size={13} />
          <span>{ratioWarning}</span>
        </div>
      )}
      {renderSlot('body', 'Body Wrap (ฉลากรอบตัว)', bodyInputRef)}
      {renderSlot('lid', 'Lid Artwork (ฉลากบนฝา)', lidInputRef)}
    </div>
  );
}

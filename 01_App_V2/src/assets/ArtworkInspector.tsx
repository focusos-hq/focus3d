import { useRef, useState } from 'react';
import { AlertTriangle, Eye, Image as ImageIcon, RefreshCw, RotateCcw, Trash2 } from 'lucide-react';
import type { AssetStore } from './assetStore';
import { getSlotDimensionsMm } from './artworkOverlay';
import type { ArtworkFitMode, ArtworkSlotSpec, SceneObject } from '../types/scene';

interface ArtworkInspectorProps {
  object: SceneObject;
  artworks?: {
    body?: ArtworkSlotSpec;
    lid?: ArtworkSlotSpec;
  };
  assetStore: AssetStore;
  disabled: boolean;
  activeSlot?: 'body' | 'lid' | null;
  guideOpacity?: number;
  forceGuideOverArtwork?: boolean;
  onGuideOpacityChange?: (opacity: number) => void;
  onToggleForceGuide?: () => void;
  onAssignSlot: (
    slot: 'body' | 'lid',
    file: File,
    aspectRatio: number,
  ) => Promise<void>;
  onUpdateSlot: (slot: 'body' | 'lid', patch: Partial<ArtworkSlotSpec>) => void;
  onPreviewSlot?: (slot: 'body' | 'lid', patch: Partial<ArtworkSlotSpec>) => void;
  onSlotDragStart?: () => void;
  onSlotDragEnd?: (label: string) => void;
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
  object,
  artworks,
  assetStore,
  disabled,
  activeSlot,
  guideOpacity = 0.4,
  forceGuideOverArtwork = false,
  onGuideOpacityChange,
  onToggleForceGuide,
  onAssignSlot,
  onUpdateSlot,
  onPreviewSlot,
  onSlotDragStart,
  onSlotDragEnd,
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
    const hasImage = Boolean(spec?.assetRef);
    const thumbUrl = spec?.assetRef ? assetStore.getObjectUrl(spec.assetRef) : undefined;
    const heightRatio = spec?.heightRatio ?? 0.72;
    const opacityPct = Math.round((spec?.opacity ?? 1) * 100);
    const dims = getSlotDimensionsMm(object, slot, heightRatio);
    const isHighlighted = activeSlot === slot;

    return (
      <div className={`artwork-slot-card ${isHighlighted ? 'is-active-slot' : ''}`}>
        <input
          ref={inputRef}
          type="file"
          accept=".png,.jpg,.jpeg,.webp"
          style={{ display: 'none' }}
          onChange={(e) => void handleFilePick(slot, e)}
        />
        <div className="panel-header-row" style={{ marginBottom: 4 }}>
          <span className="artwork-slot-title">{title}</span>
          <div style={{ display: 'flex', gap: 4 }}>
            <button
              type="button"
              className="mini-action-btn"
              disabled={disabled}
              onClick={() => inputRef.current?.click()}
            >
              {hasImage ? (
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
            {hasImage && (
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

        <div className="artwork-dim-badge">{dims.label}</div>

        {slot === 'body' && (
          <div className="floor-inputs" style={{ marginTop: 6 }}>
            <label className="axis-field">
              <span>HEIGHT (%)</span>
              <input
                type="number"
                min={10}
                max={100}
                step={5}
                disabled={disabled}
                value={Math.round(heightRatio * 100)}
                onChange={(e) => {
                  const pct = Math.min(100, Math.max(10, Number(e.target.value) || 72));
                  onUpdateSlot(slot, { heightRatio: pct / 100 });
                }}
              />
            </label>
            <label className="axis-field">
              <span>SEAM (°)</span>
              <input
                type="number"
                step={15}
                disabled={disabled}
                value={spec?.seamDeg ?? 0}
                onChange={(e) =>
                  onUpdateSlot(slot, { seamDeg: Number(e.target.value) || 0 })
                }
              />
            </label>
          </div>
        )}

        {hasImage && spec && (
          <>
            {thumbUrl && (
              <div className="artwork-thumb" style={{ marginTop: 6 }}>
                <img
                  src={thumbUrl}
                  alt={`${title} thumbnail`}
                  style={{ opacity: spec.opacity ?? 1 }}
                />
              </div>
            )}

            <div className="opacity-control" style={{ marginTop: 8 }}>
              <div className="opacity-header">
                <span>OPACITY ({opacityPct}%)</span>
                <button
                  type="button"
                  className="mini-action-btn"
                  disabled={disabled || opacityPct === 100}
                  onClick={() => onUpdateSlot(slot, { opacity: 1 })}
                  title="Reset opacity to 100%"
                >
                  <RotateCcw size={10} style={{ marginRight: 3, verticalAlign: '-1px' }} />
                  100%
                </button>
              </div>
              <div className="opacity-row">
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  disabled={disabled}
                  value={opacityPct}
                  aria-label={`${title} Opacity`}
                  onPointerDown={() => onSlotDragStart?.()}
                  onChange={(e) => {
                    const next = Math.min(100, Math.max(0, Number(e.target.value))) / 100;
                    if (onPreviewSlot) {
                      onPreviewSlot(slot, { opacity: next });
                    } else {
                      onUpdateSlot(slot, { opacity: next });
                    }
                  }}
                  onPointerUp={() => onSlotDragEnd?.(`Change ${slot} opacity`)}
                  onKeyUp={() => onSlotDragEnd?.(`Change ${slot} opacity`)}
                />
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={1}
                  disabled={disabled}
                  value={opacityPct}
                  className="opacity-num-input"
                  aria-label={`${title} Opacity %`}
                  onChange={(e) => {
                    const raw = Number(e.target.value);
                    const clamped = Number.isFinite(raw) ? Math.min(100, Math.max(0, raw)) : 100;
                    onUpdateSlot(slot, { opacity: clamped / 100 });
                  }}
                />
              </div>
            </div>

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
              {slot === 'lid' && (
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

  const guidePct = Math.round(guideOpacity * 100);

  return (
    <div style={{ marginTop: 10 }}>
      <div className="spec-divider" />
      <div className="panel-header-row" style={{ marginBottom: 8 }}>
        <div className="panel-title">Smart Mockup Artwork</div>
        {onToggleForceGuide && (
          <button
            type="button"
            className={`mini-action-btn ${forceGuideOverArtwork ? 'is-active' : ''}`}
            onClick={onToggleForceGuide}
            title="สลับดู Guide กริดสีขาวทับบน Artwork"
          >
            <Eye size={11} style={{ marginRight: 3, verticalAlign: '-1px' }} />
            {forceGuideOverArtwork ? 'Guide On' : 'Grid/AW'}
          </button>
        )}
      </div>

      {onGuideOpacityChange && (
        <div className="artwork-slot-card" style={{ marginBottom: 8 }}>
          <div className="opacity-header">
            <span>GUIDE OPACITY ({guidePct}%)</span>
            <button
              type="button"
              className="mini-action-btn"
              disabled={guidePct === 40}
              onClick={() => onGuideOpacityChange(0.4)}
              title="Reset Guide Opacity to 40%"
            >
              40%
            </button>
          </div>
          <div className="opacity-row">
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={guidePct}
              aria-label="Guide Opacity"
              onChange={(e) =>
                onGuideOpacityChange(Math.min(100, Math.max(0, Number(e.target.value))) / 100)
              }
            />
            <input
              type="number"
              min={0}
              max={100}
              step={1}
              value={guidePct}
              className="opacity-num-input"
              aria-label="Guide Opacity %"
              onChange={(e) => {
                const raw = Number(e.target.value);
                const clamped = Number.isFinite(raw) ? Math.min(100, Math.max(0, raw)) : 40;
                onGuideOpacityChange(clamped / 100);
              }}
            />
          </div>
        </div>
      )}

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

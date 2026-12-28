import { useRef, useState } from 'react';
import {
  AlertTriangle,
  Crosshair,
  Eye,
  Image as ImageIcon,
  Lock,
  RefreshCw,
  RotateCcw,
  Trash2,
  Unlock,
} from 'lucide-react';
import type { AssetStore } from './assetStore';
import { getSlotDimensionsMm } from './artworkMath';
import type { ArtworkBackMode, ArtworkFitMode, ArtworkSlotSpec, SceneObject } from '../types/scene';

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
  onAssignBackSlot?: (
    slot: 'body' | 'lid',
    file: File,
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
  onAssignBackSlot,
  onUpdateSlot,
  onPreviewSlot,
  onSlotDragStart,
  onSlotDragEnd,
  onRemoveSlot,
}: ArtworkInspectorProps) {
  const bodyInputRef = useRef<HTMLInputElement | null>(null);
  const lidInputRef = useRef<HTMLInputElement | null>(null);
  const backBodyInputRef = useRef<HTMLInputElement | null>(null);
  const backLidInputRef = useRef<HTMLInputElement | null>(null);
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

  const applyLive = (slot: 'body' | 'lid', patch: Partial<ArtworkSlotSpec>) => {
    if (onPreviewSlot) {
      onPreviewSlot(slot, patch);
    } else {
      onUpdateSlot(slot, patch);
    }
  };

  const startSurfaceDrag = (
    e: React.PointerEvent,
    slot: 'body' | 'lid',
    spec: ArtworkSlotSpec,
    mode: 'move' | 'scale',
    padEl: HTMLElement | null,
  ) => {
    if (disabled || !padEl) return;
    e.preventDefault();
    e.stopPropagation();
    const rect = padEl.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const initOffX = spec.offsetX ?? 0;
    const initOffY = spec.offsetY ?? 0;
    const initScaleX = spec.scaleX ?? 1;
    const initScaleY = spec.scaleY ?? 1;
    const lockAspect = spec.lockAspect !== false;

    onSlotDragStart?.();

    const onMove = (ev: PointerEvent) => {
      const dx = (ev.clientX - startX) / Math.max(1, rect.width);
      const dy = (ev.clientY - startY) / Math.max(1, rect.height);
      if (mode === 'move') {
        applyLive(slot, {
          offsetX: Math.round((initOffX + dx) * 1000) / 1000,
          offsetY: Math.round((initOffY - dy) * 1000) / 1000,
        });
      } else {
        const delta = Math.abs(dx) >= Math.abs(dy) ? dx : -dy;
        const nextX = Math.min(3, Math.max(0.15, Math.round((initScaleX + delta * 2) * 100) / 100));
        const nextY = lockAspect
          ? Math.min(3, Math.max(0.15, Math.round((initScaleY * (nextX / initScaleX)) * 100) / 100))
          : Math.min(3, Math.max(0.15, Math.round((initScaleY - dy * 2) * 100) / 100));
        applyLive(slot, { scaleX: nextX, scaleY: nextY });
      }
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      onSlotDragEnd?.(mode === 'move' ? `Move ${slot} artwork` : `Scale ${slot} artwork`);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const renderSlot = (
    slot: 'body' | 'lid',
    title: string,
    inputRef: React.RefObject<HTMLInputElement>,
    backInputRef: React.RefObject<HTMLInputElement>,
  ) => {
    const spec = artworks?.[slot];
    const hasImage = Boolean(spec?.assetRef);
    const thumbUrl = spec?.assetRef ? assetStore.getObjectUrl(spec.assetRef) : undefined;
    const heightRatio = spec?.heightRatio ?? 0.72;
    const coverageDeg = slot === 'body' ? (spec?.coverageDeg ?? 360) : 360;
    const opacityPct = Math.round((spec?.opacity ?? 1) * 100);
    const scaleX = spec?.scaleX ?? 1;
    const scaleY = spec?.scaleY ?? 1;
    const scalePct = Math.round(scaleX * 100);
    const lockAspect = spec?.lockAspect !== false;
    const offX = spec?.offsetX ?? 0;
    const offY = spec?.offsetY ?? 0;
    const dims = getSlotDimensionsMm(object, slot, heightRatio, coverageDeg);
    const isHighlighted = activeSlot === slot;
    const isOutOfBounds =
      hasImage &&
      (Math.abs(offX) + scaleX * 0.5 > 0.51 || Math.abs(offY) + scaleY * 0.5 > 0.51);

    const padRef = { current: null as HTMLDivElement | null };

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

        {/* Label Area Bounds (separate from Artwork Transform) */}
        {slot === 'body' && (
          <>
            {object.kind === 'cylinder' && (
              <div style={{ marginTop: 6 }}>
                <div className="opacity-header" style={{ marginBottom: 4 }}>
                  <span>LABEL COVERAGE ({Math.round(coverageDeg)}°)</span>
                </div>
                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                  {(
                    [
                      { label: 'Front 90°', deg: 90 },
                      { label: 'Half 180°', deg: 180 },
                      { label: 'Full 360°', deg: 360 },
                    ] as const
                  ).map((preset) => (
                    <button
                      key={preset.deg}
                      type="button"
                      className={`mini-action-btn ${Math.round(coverageDeg) === preset.deg ? 'is-active' : ''}`}
                      disabled={disabled}
                      onClick={() => onUpdateSlot(slot, { coverageDeg: preset.deg })}
                    >
                      {preset.label}
                    </button>
                  ))}
                  <input
                    type="number"
                    min={15}
                    max={360}
                    step={15}
                    disabled={disabled}
                    value={Math.round(coverageDeg)}
                    className="opacity-num-input"
                    aria-label="Custom Coverage Angle"
                    onChange={(e) => {
                      const deg = Math.min(360, Math.max(15, Number(e.target.value) || 360));
                      onUpdateSlot(slot, { coverageDeg: deg });
                    }}
                  />
                </div>
              </div>
            )}
            <div className="floor-inputs" style={{ marginTop: 6 }}>
              <label className="axis-field">
                <span>LABEL H (%)</span>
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
                <span>SEAM / FRONT (°)</span>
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
          </>
        )}

        {hasImage && spec && (
          <>
            {/* 2D Unfolded Surface Transform Pad */}
            {thumbUrl && (
              <div
                ref={(el) => {
                  padRef.current = el;
                }}
                className={`aw-uv-pad ${slot === 'lid' ? 'is-circle' : ''}`}
                title="ลากเพื่อขยับ AW หรือจับมุมเพื่อย่อ/ขยาย"
              >
                <div className="aw-uv-centerline" />
                <div
                  className="aw-uv-box"
                  style={{
                    width: `${scaleX * 100}%`,
                    height: `${scaleY * 100}%`,
                    left: `${50 + offX * 100}%`,
                    top: `${50 - offY * 100}%`,
                    transform: `translate(-50%, -50%) rotate(${spec.rotationDeg ?? 0}deg)`,
                  }}
                  onPointerDown={(e) => startSurfaceDrag(e, slot, spec, 'move', padRef.current)}
                >
                  <img
                    src={thumbUrl}
                    alt={`${title} transform preview`}
                    draggable={false}
                    style={{ opacity: spec.opacity ?? 1 }}
                  />
                  {(['nw', 'ne', 'sw', 'se'] as const).map((corner) => (
                    <span
                      key={corner}
                      className={`aw-uv-handle is-${corner}`}
                      onPointerDown={(e) =>
                        startSurfaceDrag(e, slot, spec, 'scale', padRef.current)
                      }
                    />
                  ))}
                </div>
              </div>
            )}

            {isOutOfBounds && (
              <div className="parts-warning" style={{ marginTop: 6 }}>
                <AlertTriangle size={12} />
                <span>รูปเลยขอบเขตฉลาก — ส่วนที่เกินจะถูกตัดออก</span>
              </div>
            )}

            {/* Artwork Scale & Lock Aspect */}
            <div className="opacity-control" style={{ marginTop: 8 }}>
              <div className="opacity-header">
                <span>SCALE ({scalePct}%)</span>
                <div style={{ display: 'flex', gap: 4 }}>
                  <button
                    type="button"
                    className={`mini-action-btn ${lockAspect ? 'is-active' : ''}`}
                    disabled={disabled}
                    onClick={() => onUpdateSlot(slot, { lockAspect: !lockAspect })}
                    title={lockAspect ? 'Aspect Ratio Locked' : 'Aspect Ratio Unlocked'}
                  >
                    {lockAspect ? <Lock size={10} /> : <Unlock size={10} />}
                  </button>
                  <button
                    type="button"
                    className="mini-action-btn"
                    disabled={disabled}
                    onClick={() => onUpdateSlot(slot, { offsetX: 0, offsetY: 0 })}
                    title="Center AW"
                  >
                    <Crosshair size={10} />
                  </button>
                  <button
                    type="button"
                    className="mini-action-btn"
                    disabled={disabled}
                    onClick={() =>
                      onUpdateSlot(slot, {
                        scaleX: 1,
                        scaleY: 1,
                        offsetX: 0,
                        offsetY: 0,
                        rotationDeg: 0,
                      })
                    }
                    title="Reset AW Transform"
                  >
                    <RotateCcw size={10} />
                  </button>
                </div>
              </div>
              <div className="opacity-row">
                <input
                  type="range"
                  min={20}
                  max={250}
                  step={5}
                  disabled={disabled}
                  value={scalePct}
                  aria-label={`${title} Scale`}
                  onPointerDown={() => onSlotDragStart?.()}
                  onChange={(e) => {
                    const next = Math.min(250, Math.max(20, Number(e.target.value))) / 100;
                    applyLive(slot, {
                      scaleX: next,
                      scaleY: lockAspect ? next : scaleY,
                    });
                  }}
                  onPointerUp={() => onSlotDragEnd?.(`Scale ${slot} artwork`)}
                  onKeyUp={() => onSlotDragEnd?.(`Scale ${slot} artwork`)}
                />
                <input
                  type="number"
                  min={10}
                  max={300}
                  step={5}
                  disabled={disabled}
                  value={scalePct}
                  className="opacity-num-input"
                  aria-label={`${title} Scale %`}
                  onChange={(e) => {
                    const raw = Number(e.target.value);
                    const clamped = Number.isFinite(raw) ? Math.min(300, Math.max(10, raw)) : 100;
                    const s = clamped / 100;
                    onUpdateSlot(slot, { scaleX: s, scaleY: lockAspect ? s : scaleY });
                  }}
                />
              </div>
            </div>

            {/* Opacity */}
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
                    applyLive(slot, { opacity: next });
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

            {/* Offset X / Y in mm */}
            <div className="floor-inputs" style={{ marginTop: 6 }}>
              <label className="axis-field">
                <span>OFFSET X (MM)</span>
                <input
                  type="number"
                  step={1}
                  disabled={disabled}
                  value={Math.round(offX * dims.widthMm * 10) / 10}
                  onChange={(e) => {
                    const mm = Number(e.target.value) || 0;
                    onUpdateSlot(slot, {
                      offsetX: dims.widthMm > 0 ? Math.round((mm / dims.widthMm) * 1000) / 1000 : 0,
                    });
                  }}
                />
              </label>
              <label className="axis-field">
                <span>OFFSET Y (MM)</span>
                <input
                  type="number"
                  step={1}
                  disabled={disabled}
                  value={Math.round(offY * dims.heightMm * 10) / 10}
                  onChange={(e) => {
                    const mm = Number(e.target.value) || 0;
                    onUpdateSlot(slot, {
                      offsetY: dims.heightMm > 0 ? Math.round((mm / dims.heightMm) * 1000) / 1000 : 0,
                    });
                  }}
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

            {/* V2-064: Back / Backing Mode (White / Solid / Clear / Custom Image) */}
            <div className="spec-divider" style={{ margin: '10px 0 8px' }} />
            <input
              ref={backInputRef}
              type="file"
              accept=".png,.jpg,.jpeg,.webp"
              style={{ display: 'none' }}
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f || !onAssignBackSlot) return;
                await onAssignBackSlot(slot, f);
              }}
            />
            <div className="floor-inputs">
              <label className="axis-field">
                <span>BACKING / ด้านหลัง</span>
                <select
                  className="sort-select"
                  style={{ padding: '4px 6px', fontSize: 11 }}
                  disabled={disabled}
                  value={spec.backMode ?? 'clear'}
                  onChange={(e) =>
                    onUpdateSlot(slot, {
                      backMode: e.target.value as ArtworkBackMode,
                    })
                  }
                >
                  <option value="white">White (ฉลากขาว)</option>
                  <option value="solid">Solid Color</option>
                  <option value="clear">Clear (สติ๊กเกอร์ใส)</option>
                  <option value="image">Custom Image</option>
                </select>
              </label>
              {spec.backMode === 'solid' && (
                <label className="axis-field">
                  <span>BACK COLOR</span>
                  <input
                    type="color"
                    disabled={disabled}
                    value={spec.backColor ?? '#ffffff'}
                    onChange={(e) => onUpdateSlot(slot, { backColor: e.target.value })}
                    style={{ height: 28, padding: 2 }}
                  />
                </label>
              )}
              {spec.backMode === 'image' && (
                <div className="axis-field" style={{ justifyContent: 'flex-end' }}>
                  <span>BACK IMAGE</span>
                  <button
                    type="button"
                    className="mini-action-btn"
                    disabled={disabled}
                    onClick={() => backInputRef.current?.click()}
                  >
                    {spec.backAssetRef ? 'Replace' : 'Upload'}
                  </button>
                </div>
              )}
            </div>

            {spec.backMode && spec.backMode !== 'clear' && (
              <div className="opacity-control" style={{ marginTop: 6 }}>
                <div className="opacity-header">
                  <span>BACK OPACITY ({Math.round((spec.backOpacity ?? 1) * 100)}%)</span>
                  <button
                    type="button"
                    className="mini-action-btn"
                    disabled={disabled || Math.round((spec.backOpacity ?? 1) * 100) === 100}
                    onClick={() => onUpdateSlot(slot, { backOpacity: 1 })}
                  >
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
                    value={Math.round((spec.backOpacity ?? 1) * 100)}
                    aria-label={`${title} Backing Opacity`}
                    onPointerDown={() => onSlotDragStart?.()}
                    onChange={(e) =>
                      applyLive(slot, {
                        backOpacity: Math.min(100, Math.max(0, Number(e.target.value))) / 100,
                      })
                    }
                    onPointerUp={() => onSlotDragEnd?.(`Change ${slot} backing opacity`)}
                    onKeyUp={() => onSlotDragEnd?.(`Change ${slot} backing opacity`)}
                  />
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={1}
                    disabled={disabled}
                    value={Math.round((spec.backOpacity ?? 1) * 100)}
                    className="opacity-num-input"
                    onChange={(e) => {
                      const raw = Number(e.target.value);
                      const clamped = Number.isFinite(raw) ? Math.min(100, Math.max(0, raw)) : 100;
                      onUpdateSlot(slot, { backOpacity: clamped / 100 });
                    }}
                  />
                </div>
              </div>
            )}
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
      {renderSlot('body', 'Body Wrap (ฉลากรอบตัว)', bodyInputRef, backBodyInputRef)}
      {renderSlot('lid', 'Lid Artwork (ฉลากบนฝา)', lidInputRef, backLidInputRef)}
    </div>
  );
}

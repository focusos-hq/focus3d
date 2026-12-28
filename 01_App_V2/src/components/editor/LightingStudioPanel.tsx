import { useRef } from 'react';
import { Image as ImageIcon, RotateCcw, Sun } from 'lucide-react';
import { ATMOSPHERE_MOODS, LIGHTING_PRESETS } from '../../scene/packagingPresets';
import type {
  AtmosphereMood,
  BackdropMode,
  LightConfig,
  LightingPresetKind,
  LightingStudioSpec,
  SceneBackgroundSpec,
} from '../../types/scene';

interface LightingStudioPanelProps {
  lighting?: LightingStudioSpec;
  background?: SceneBackgroundSpec;
  disabled: boolean;
  onChange: (next: LightingStudioSpec) => void;
  onBackgroundChange?: (next: SceneBackgroundSpec) => void;
  onUploadBackgroundImage?: (file: File) => Promise<void>;
  onReset: () => void;
}

export function LightingStudioPanel({
  lighting,
  background,
  disabled,
  onChange,
  onBackgroundChange,
  onUploadBackgroundImage,
  onReset,
}: LightingStudioPanelProps) {
  const current: LightingStudioSpec = lighting ?? LIGHTING_PRESETS['soft-product'].spec;
  const currentBg: SceneBackgroundSpec = background ?? {
    mood: 'clean-white',
    backdropMode: 'mood',
    solidColor: '#f8fafc',
    gradientTop: '#ffffff',
    gradientBottom: '#e2e8f0',
  };
  const bgFileRef = useRef<HTMLInputElement | null>(null);

  const updateLight = (
    role: 'key' | 'fill' | 'rim',
    patch: Partial<LightConfig>,
  ) => {
    onChange({
      ...current,
      [role]: {
        ...current[role],
        ...patch,
      },
    });
  };

  const renderLightRow = (role: 'key' | 'fill' | 'rim', label: string) => {
    const cfg = current[role];
    return (
      <div className="artwork-slot-card" style={{ marginBottom: 8 }}>
        <div className="panel-header-row" style={{ marginBottom: 6 }}>
          <label className="checkbox-field" style={{ marginTop: 0, fontWeight: 600 }}>
            <input
              type="checkbox"
              disabled={disabled}
              checked={cfg.enabled}
              onChange={(e) => updateLight(role, { enabled: e.target.checked })}
            />
            <span>{label}</span>
          </label>
          <input
            type="color"
            disabled={disabled || !cfg.enabled}
            value={cfg.color}
            onChange={(e) => updateLight(role, { color: e.target.value })}
            aria-label={`${label} Color`}
            style={{ width: 28, height: 22, padding: 0, border: 'none', background: 'transparent' }}
          />
        </div>

        {cfg.enabled && (
          <>
            <div className="opacity-header">
              <span>INTENSITY ({cfg.intensity.toFixed(2)})</span>
              <span>ANGLE ({cfg.angleDeg}°)</span>
            </div>
            <div className="floor-inputs" style={{ marginTop: 4 }}>
              <input
                type="range"
                min={0}
                max={2.2}
                step={0.05}
                disabled={disabled}
                value={cfg.intensity}
                aria-label={`${label} Intensity`}
                onChange={(e) => updateLight(role, { intensity: Number(e.target.value) })}
              />
              <input
                type="range"
                min={-180}
                max={180}
                step={5}
                disabled={disabled}
                value={cfg.angleDeg}
                aria-label={`${label} Angle`}
                onChange={(e) => updateLight(role, { angleDeg: Number(e.target.value) })}
              />
            </div>
          </>
        )}
      </div>
    );
  };

  return (
    <div className="panel-section">
      <div className="panel-header-row" style={{ marginBottom: 8 }}>
        <div className="panel-title">
          <Sun size={12} style={{ verticalAlign: '-2px', marginRight: 5 }} />
          Lighting &amp; Atmosphere
        </div>
        <button
          type="button"
          className="mini-action-btn"
          disabled={disabled}
          onClick={onReset}
          title="Reset Lighting & Background"
        >
          <RotateCcw size={10} style={{ marginRight: 3, verticalAlign: '-1px' }} />
          Reset
        </button>
      </div>

      {onBackgroundChange && (
        <div className="artwork-slot-card" style={{ marginBottom: 10 }}>
          <div className="opacity-header" style={{ marginBottom: 6 }}>
            <span>SCENE MOOD (V2-068)</span>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 8 }}>
            {(Object.entries(ATMOSPHERE_MOODS) as Array<[AtmosphereMood, (typeof ATMOSPHERE_MOODS)['clean-white']]>).map(
              ([moodKey, cfg]) => (
                <button
                  key={moodKey}
                  type="button"
                  className={`mini-action-btn ${currentBg.mood === moodKey && currentBg.backdropMode === 'mood' ? 'is-active' : ''}`}
                  disabled={disabled}
                  onClick={() => {
                    onBackgroundChange({
                      ...currentBg,
                      mood: moodKey,
                      backdropMode: 'mood',
                    });
                    onChange({ ...LIGHTING_PRESETS[cfg.lightingPreset].spec });
                  }}
                >
                  <span
                    className="swatch"
                    style={{ background: cfg.swatch, display: 'inline-block', marginRight: 4, verticalAlign: '-1px' }}
                  />
                  {cfg.label}
                </button>
              ),
            )}
          </div>

          <label className="field" style={{ marginBottom: 6 }}>
            <span>Backdrop Mode</span>
            <select
              className="sort-select"
              disabled={disabled}
              value={currentBg.backdropMode}
              onChange={(e) =>
                onBackgroundChange({
                  ...currentBg,
                  backdropMode: e.target.value as BackdropMode,
                })
              }
            >
              <option value="mood">Follow Mood Preset</option>
              <option value="solid">Solid Color</option>
              <option value="gradient">Gradient</option>
              <option value="image">Custom Image</option>
              <option value="transparent">Transparent</option>
            </select>
          </label>

          {currentBg.backdropMode === 'solid' && (
            <label className="field" style={{ marginBottom: 0 }}>
              <span>Background Color</span>
              <input
                type="color"
                disabled={disabled}
                value={currentBg.solidColor ?? '#f8fafc'}
                onChange={(e) =>
                  onBackgroundChange({ ...currentBg, solidColor: e.target.value })
                }
              />
            </label>
          )}

          {currentBg.backdropMode === 'gradient' && (
            <div className="floor-inputs">
              <label className="axis-field">
                <span>TOP</span>
                <input
                  type="color"
                  disabled={disabled}
                  value={currentBg.gradientTop ?? '#ffffff'}
                  onChange={(e) =>
                    onBackgroundChange({ ...currentBg, gradientTop: e.target.value })
                  }
                  style={{ height: 28, padding: 2 }}
                />
              </label>
              <label className="axis-field">
                <span>BOTTOM</span>
                <input
                  type="color"
                  disabled={disabled}
                  value={currentBg.gradientBottom ?? '#e2e8f0'}
                  onChange={(e) =>
                    onBackgroundChange({ ...currentBg, gradientBottom: e.target.value })
                  }
                  style={{ height: 28, padding: 2 }}
                />
              </label>
            </div>
          )}

          {currentBg.backdropMode === 'image' && onUploadBackgroundImage && (
            <>
              <input
                ref={bgFileRef}
                type="file"
                accept=".png,.jpg,.jpeg,.webp"
                style={{ display: 'none' }}
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (!f) return;
                  await onUploadBackgroundImage(f);
                }}
              />
              <button
                type="button"
                className="mini-action-btn"
                disabled={disabled}
                onClick={() => bgFileRef.current?.click()}
              >
                <ImageIcon size={11} style={{ marginRight: 4, verticalAlign: '-1px' }} />
                {currentBg.imageAssetRef ? 'Replace Backdrop Image' : 'Upload Backdrop Image'}
              </button>
            </>
          )}
        </div>
      )}

      <label className="field">
        <span>Lighting Preset</span>
        <select
          className="sort-select"
          disabled={disabled}
          value={current.preset}
          onChange={(e) => {
            const p = e.target.value as LightingPresetKind;
            onChange({ ...LIGHTING_PRESETS[p].spec });
          }}
        >
          {Object.entries(LIGHTING_PRESETS).map(([key, item]) => (
            <option key={key} value={key}>
              {item.label}
            </option>
          ))}
        </select>
      </label>

      <label className="field">
        <span>Ambient ({current.ambientIntensity.toFixed(2)})</span>
        <input
          type="range"
          min={0.1}
          max={1.5}
          step={0.05}
          disabled={disabled}
          value={current.ambientIntensity}
          onChange={(e) =>
            onChange({ ...current, ambientIntensity: Number(e.target.value) })
          }
        />
      </label>

      {renderLightRow('key', 'Key Light (ไฟหลัก)')}
      {renderLightRow('fill', 'Fill Light (ไฟเติม)')}
      {renderLightRow('rim', 'Rim Light (ไฟขอบ)')}
    </div>
  );
}

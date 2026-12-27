import { RotateCcw, Sun } from 'lucide-react';
import { LIGHTING_PRESETS } from '../../scene/packagingPresets';
import type { LightConfig, LightingPresetKind, LightingStudioSpec } from '../../types/scene';

interface LightingStudioPanelProps {
  lighting?: LightingStudioSpec;
  disabled: boolean;
  onChange: (next: LightingStudioSpec) => void;
  onReset: () => void;
}

export function LightingStudioPanel({
  lighting,
  disabled,
  onChange,
  onReset,
}: LightingStudioPanelProps) {
  const current: LightingStudioSpec = lighting ?? LIGHTING_PRESETS['soft-product'].spec;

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
          Lighting Studio
        </div>
        <button
          type="button"
          className="mini-action-btn"
          disabled={disabled}
          onClick={onReset}
          title="Reset Lighting Studio"
        >
          <RotateCcw size={10} style={{ marginRight: 3, verticalAlign: '-1px' }} />
          Reset
        </button>
      </div>

      <label className="field">
        <span>Preset</span>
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

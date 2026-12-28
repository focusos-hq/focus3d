import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Box,
  Camera,
  Download,
  FileSpreadsheet,
  FileText,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import type { AssetStore } from '../assets/assetStore';
import type { CameraPose } from '../components/Viewport3D';
import { deriveProductionParts } from '../parts/partsHelper';
import {
  exportBlenderRenderPackage,
  exportSceneToBlenderGlb,
  inspectBlenderExportReadiness,
} from './exportGlb';
import {
  RENDER_PRESETS,
  renderSceneToPngDataUrl,
  type ExportBackground,
  type ExportCameraAngle,
  type ExportResolution,
  type RenderFloorStyle,
  type RenderPreset,
  type RenderQuality,
} from './exportPng';
import { downloadPartsCsv, exportProductionPdf } from './exportProduction';
import type { SceneState } from '../types/scene';

interface ExportPanelProps {
  scene: SceneState;
  assetStore: AssetStore;
  currentCameraPose?: CameraPose | null;
  selectedIds?: string[];
}

export function ExportPanel({ scene, assetStore, currentCameraPose, selectedIds = [] }: ExportPanelProps) {
  const defaultPreset: RenderPreset =
    scene.workspace === 'booth' ? 'booth-event' : 'product-soft';

  const [preset, setPreset] = useState<RenderPreset>(defaultPreset);
  const [quality, setQuality] = useState<RenderQuality>('high');
  const [resolution, setResolution] = useState<ExportResolution>('4k');
  const [background, setBackground] = useState<ExportBackground>('studio');
  const [floorStyle, setFloorStyle] = useState<RenderFloorStyle>('shadow');
  const [cameraAngle, setCameraAngle] = useState<ExportCameraAngle>(
    currentCameraPose ? 'current' : 'iso',
  );
  const [showGrid, setShowGrid] = useState(false);

  const [keyLight, setKeyLight] = useState(RENDER_PRESETS[defaultPreset].keyLight);
  const [fillLight, setFillLight] = useState(RENDER_PRESETS[defaultPreset].fillLight);
  const [exposure, setExposure] = useState(RENDER_PRESETS[defaultPreset].exposure);
  const [lightAngleDeg, setLightAngleDeg] = useState(RENDER_PRESETS[defaultPreset].lightAngleDeg);
  const [shadowIntensity, setShadowIntensity] = useState(
    RENDER_PRESETS[defaultPreset].shadowIntensity,
  );
  const [shadowSoftness, setShadowSoftness] = useState(
    RENDER_PRESETS[defaultPreset].shadowSoftness,
  );
  const [contrast, setContrast] = useState(1.0);
  const [saturation, setSaturation] = useState(1.0);
  const [warmth, setWarmth] = useState(0.0);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [rendering, setRendering] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingGlb, setExportingGlb] = useState(false);
  const [blenderScope, setBlenderScope] = useState<'scene' | 'selected'>('scene');
  const [blenderNote, setBlenderNote] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const blenderReadiness = useMemo(
    () => inspectBlenderExportReadiness(scene, assetStore),
    [scene, assetStore],
  );

  const applyPreset = (nextPreset: RenderPreset) => {
    const cfg = RENDER_PRESETS[nextPreset];
    setPreset(nextPreset);
    setKeyLight(cfg.keyLight);
    setFillLight(cfg.fillLight);
    setExposure(cfg.exposure);
    setLightAngleDeg(cfg.lightAngleDeg);
    setShadowIntensity(cfg.shadowIntensity);
    setShadowSoftness(cfg.shadowSoftness);
  };

  const incompleteCount = useMemo(
    () => deriveProductionParts(scene.objects, scene.groups).filter((p) => p.isIncomplete).length,
    [scene.objects, scene.groups],
  );

  const renderOptions = useMemo(
    () => ({
      resolution,
      background,
      cameraAngle,
      showGrid,
      preset,
      quality,
      floorStyle: background === 'transparent' ? ('none' as const) : floorStyle,
      keyLight,
      fillLight,
      exposure,
      lightAngleDeg,
      shadowIntensity,
      shadowSoftness,
      contrast,
      saturation,
      warmth,
      currentCameraPose,
    }),
    [
      resolution,
      background,
      cameraAngle,
      showGrid,
      preset,
      quality,
      floorStyle,
      keyLight,
      fillLight,
      exposure,
      lightAngleDeg,
      shadowIntensity,
      shadowSoftness,
      contrast,
      saturation,
      warmth,
      currentCameraPose,
    ],
  );

  const generatePreview = useCallback(async () => {
    setRendering(true);
    try {
      const url = await renderSceneToPngDataUrl(scene, assetStore, renderOptions, 0.28);
      setPreviewUrl(url);
    } finally {
      setRendering(false);
    }
  }, [scene, assetStore, renderOptions]);

  useEffect(() => {
    void generatePreview();
  }, [generatePreview]);

  const handleDownloadPng = async () => {
    setExporting(true);
    setExportError(null);
    try {
      const dataUrl = await renderSceneToPngDataUrl(scene, assetStore, renderOptions, 1);
      const a = document.createElement('a');
      a.href = dataUrl;
      const safeName =
        (scene.projectName || 'focus-3d-render').replace(/[^\w\s-]/g, '').trim() ||
        'focus-3d-render';
      a.download = `${safeName}-${quality}-${resolution}.png`;
      a.click();
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'ส่งออก PNG ไม่สำเร็จ');
    } finally {
      setExporting(false);
    }
  };

  const handleExportPdf = async () => {
    setExportingPdf(true);
    setExportError(null);
    try {
      await exportProductionPdf(scene, assetStore);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'ส่งออก PDF ไม่สำเร็จ');
    } finally {
      setExportingPdf(false);
    }
  };

  const handleDownloadHybridRgba = async () => {
    setExporting(true);
    setExportError(null);
    try {
      const dataUrl = await renderSceneToPngDataUrl(
        scene,
        assetStore,
        {
          ...renderOptions,
          background: 'transparent',
          floorStyle: 'none',
          showGrid: false,
          quality: 'high',
        },
        1,
      );
      const a = document.createElement('a');
      a.href = dataUrl;
      const safeName =
        (scene.projectName || 'focus-3d-render').replace(/[^\w\s-]/g, '').trim() ||
        'focus-3d-render';
      a.download = `${safeName}-product-rgba-${resolution}.png`;
      a.click();
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'ส่งออก Product RGBA ไม่สำเร็จ');
    } finally {
      setExporting(false);
    }
  };

  const handleExportBlenderGlb = async () => {
    setExportingGlb(true);
    setExportError(null);
    setBlenderNote(null);
    try {
      const targetIds = blenderScope === 'selected' && selectedIds.length > 0 ? selectedIds : undefined;
      const report = await exportSceneToBlenderGlb(scene, assetStore, targetIds);
      setBlenderNote(
        `ส่งออก ${report.exportedObjects} ชิ้นเป็น .glb แล้ว — เปิดใน Blender: File > Import > glTF 2.0 (.glb)`,
      );
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'ส่งออก GLB ไม่สำเร็จ');
    } finally {
      setExportingGlb(false);
    }
  };

  const handleExportRenderPackage = async () => {
    setExportingGlb(true);
    setExportError(null);
    setBlenderNote(null);
    try {
      const mapPreset =
        preset === 'bright-clean'
          ? 'bright_clean'
          : preset === 'warm'
            ? 'warm_premium'
            : preset === 'booth-event'
              ? 'rim_light'
              : 'soft_product';
      const targetIds = blenderScope === 'selected' && selectedIds.length > 0 ? selectedIds : undefined;
      const report = await exportBlenderRenderPackage(scene, assetStore, mapPreset, targetIds);
      setBlenderNote(
        `ส่งออก Render Package (${report.exportedObjects} ชิ้น: .glb + .py) แล้ว — เปิด Blender → Scripting → เปิดไฟล์ .py → กด Run ▶ → กด F12`,
      );
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'ส่งออก Render Package ไม่สำเร็จ');
    } finally {
      setExportingGlb(false);
    }
  };

  return (
    <div className="export-layout">
      <aside className="panel panel-left">
        <div className="panel-section">
          <div className="panel-header-row" style={{ marginBottom: 8 }}>
            <div className="panel-title">
              <Sparkles size={12} style={{ verticalAlign: '-2px', marginRight: 5 }} />
              Render Studio
            </div>
            <span className="workspace-pill">PBR</span>
          </div>

          <label className="field">
            <span>Lighting Preset</span>
            <select
              className="sort-select"
              value={preset}
              onChange={(e) => applyPreset(e.target.value as RenderPreset)}
            >
              {Object.entries(RENDER_PRESETS).map(([key, cfg]) => (
                <option key={key} value={key}>
                  {cfg.label}
                </option>
              ))}
            </select>
          </label>

          <div className="floor-inputs" style={{ marginBottom: 10 }}>
            <label className="axis-field">
              <span>QUALITY</span>
              <select
                className="sort-select"
                style={{ padding: '6px 8px', fontSize: 12 }}
                value={quality}
                onChange={(e) => setQuality(e.target.value as RenderQuality)}
              >
                <option value="high">Final (4K Shadows + Glass)</option>
                <option value="realistic">Realistic (PBR Glass)</option>
                <option value="draft">Draft (Fast)</option>
              </select>
            </label>
            <label className="axis-field">
              <span>RESOLUTION</span>
              <select
                className="sort-select"
                style={{ padding: '6px 8px', fontSize: 12 }}
                value={resolution}
                onChange={(e) => setResolution(e.target.value as ExportResolution)}
              >
                <option value="4k">4K UHD (16:9)</option>
                <option value="hd">Full HD (16:9)</option>
                <option value="16:9">QHD (16:9)</option>
                <option value="square">Square (1:1)</option>
                <option value="4:5">Portrait (4:5)</option>
              </select>
            </label>
          </div>

          <label className="field">
            <span>Camera Framing</span>
            <select
              className="sort-select"
              value={cameraAngle}
              onChange={(e) => setCameraAngle(e.target.value as ExportCameraAngle)}
            >
              {currentCameraPose && <option value="current">Current Camera View</option>}
              <option value="iso">Isometric (3/4 View)</option>
              <option value="front">Front View</option>
              <option value="side">Side View</option>
              <option value="top">Top View</option>
            </select>
          </label>

          <div className="floor-inputs" style={{ marginBottom: 10 }}>
            <label className="axis-field">
              <span>BACKGROUND</span>
              <select
                className="sort-select"
                style={{ padding: '6px 8px', fontSize: 12 }}
                value={background}
                onChange={(e) => setBackground(e.target.value as ExportBackground)}
              >
                <option value="studio">Studio</option>
                <option value="white">Pure White</option>
                <option value="transparent">Transparent</option>
              </select>
            </label>
            <label className="axis-field">
              <span>FLOOR</span>
              <select
                className="sort-select"
                style={{ padding: '6px 8px', fontSize: 12 }}
                disabled={background === 'transparent'}
                value={background === 'transparent' ? 'none' : floorStyle}
                onChange={(e) => setFloorStyle(e.target.value as RenderFloorStyle)}
              >
                <option value="shadow">Shadow Catcher</option>
                <option value="solid">Matte Floor</option>
                <option value="none">No Floor</option>
              </select>
            </label>
          </div>

          <label className="field">
            <span>Brightness / Exposure ({exposure.toFixed(2)})</span>
            <input
              type="range"
              min={0.6}
              max={1.6}
              step={0.05}
              value={exposure}
              onChange={(e) => setExposure(Number(e.target.value))}
            />
          </label>

          <label className="field">
            <span>Key Light ({keyLight.toFixed(2)}) · Fill ({fillLight.toFixed(2)})</span>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              <input
                type="range"
                min={0.2}
                max={2}
                step={0.05}
                value={keyLight}
                aria-label="Key Light"
                onChange={(e) => setKeyLight(Number(e.target.value))}
              />
              <input
                type="range"
                min={0.2}
                max={1.5}
                step={0.05}
                value={fillLight}
                aria-label="Fill Light"
                onChange={(e) => setFillLight(Number(e.target.value))}
              />
            </div>
          </label>

          <label className="field">
            <span>Light Direction ({lightAngleDeg}°)</span>
            <input
              type="range"
              min={-180}
              max={180}
              step={5}
              value={lightAngleDeg}
              onChange={(e) => setLightAngleDeg(Number(e.target.value))}
            />
          </label>

          <label className="field">
            <span>
              Shadow Intensity ({Math.round(shadowIntensity * 100)}%) · Softness ({shadowSoftness})
            </span>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              <input
                type="range"
                min={0}
                max={0.5}
                step={0.02}
                value={shadowIntensity}
                aria-label="Shadow Intensity"
                onChange={(e) => setShadowIntensity(Number(e.target.value))}
              />
              <input
                type="range"
                min={1}
                max={8}
                step={0.5}
                value={shadowSoftness}
                aria-label="Shadow Softness"
                onChange={(e) => setShadowSoftness(Number(e.target.value))}
              />
            </div>
          </label>

          <label className="field">
            <span>
              Contrast ({contrast.toFixed(2)}) · Sat ({saturation.toFixed(2)}) · Warmth ({warmth > 0 ? '+' : ''}{Math.round(warmth * 100)})
            </span>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
              <input
                type="range"
                min={0.8}
                max={1.3}
                step={0.05}
                value={contrast}
                aria-label="Contrast"
                onChange={(e) => setContrast(Number(e.target.value))}
              />
              <input
                type="range"
                min={0.7}
                max={1.4}
                step={0.05}
                value={saturation}
                aria-label="Saturation"
                onChange={(e) => setSaturation(Number(e.target.value))}
              />
              <input
                type="range"
                min={-0.5}
                max={0.5}
                step={0.05}
                value={warmth}
                aria-label="Warmth"
                onChange={(e) => setWarmth(Number(e.target.value))}
              />
            </div>
          </label>

          <label className="checkbox-field">
            <input
              type="checkbox"
              checked={showGrid}
              onChange={(e) => setShowGrid(e.target.checked)}
            />
            <span>แสดงเส้นกริดบนพื้น</span>
          </label>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 14 }}>
            <button
              type="button"
              className="primary-btn"
              style={{ justifyContent: 'center' }}
              onClick={() => void handleDownloadPng()}
              disabled={exporting}
            >
              <Download size={15} />
              <span>
                {exporting
                  ? 'กำลังเรนเดอร์...'
                  : `Render & Download PNG (${resolution.toUpperCase()})`}
              </span>
            </button>

            <button
              type="button"
              className="header-btn"
              style={{ justifyContent: 'center' }}
              onClick={() => void handleDownloadHybridRgba()}
              disabled={exporting}
              title="ส่งออกเฉพาะตัวสินค้าพื้นใส (สำหรับ Hybrid Compositing)"
            >
              <Download size={14} />
              <span>Product RGBA Pass (Hybrid)</span>
            </button>

            <button
              type="button"
              className="header-btn"
              style={{ justifyContent: 'center' }}
              onClick={() => void generatePreview()}
              disabled={rendering}
            >
              <RefreshCw size={14} />
              <span>รีเฟรชพรีวิว</span>
            </button>
          </div>
        </div>

        <div className="spec-divider" />

        <div className="panel-section">
          <div className="panel-title">Production Pack (PDF &amp; CSV)</div>

          {incompleteCount > 0 && (
            <div className="parts-warning" style={{ marginBottom: 10 }}>
              <AlertTriangle size={13} />
              <span>มีข้อมูลผลิตไม่ครบ {incompleteCount} ชิ้น (จะถูกทำเครื่องหมายในเอกสาร)</span>
            </div>
          )}

          {exportError && (
            <div className="error-banner" style={{ borderRadius: 6, marginBottom: 10 }}>
              <span>{exportError}</span>
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <button
              type="button"
              className="header-btn"
              style={{ justifyContent: 'center' }}
              onClick={() => void handleExportPdf()}
              disabled={exportingPdf}
            >
              <FileText size={14} />
              <span>{exportingPdf ? 'กำลังจัดเตรียม 4 มุมมอง...' : 'Production PDF (4 Views)'}</span>
            </button>

            <button
              type="button"
              className="header-btn"
              style={{ justifyContent: 'center' }}
              onClick={() => downloadPartsCsv(scene)}
            >
              <FileSpreadsheet size={14} />
              <span>ดาวน์โหลด Parts CSV</span>
            </button>
          </div>
        </div>

        <div className="spec-divider" />

        <div className="panel-section">
          <div className="panel-header-row" style={{ marginBottom: 8 }}>
            <div className="panel-title">Open in Blender (.GLB)</div>
            <span className="workspace-pill">V2-070</span>
          </div>

          <label className="field" style={{ marginBottom: 8 }}>
            <span>Export Scope</span>
            <select
              className="sort-select"
              value={blenderScope}
              onChange={(e) => setBlenderScope(e.target.value as 'scene' | 'selected')}
            >
              <option value="scene">Entire Scene ({scene.objects.length} objects)</option>
              <option value="selected" disabled={selectedIds.length === 0}>
                Selected Object ({selectedIds.length})
              </option>
            </select>
          </label>

          {blenderReadiness.missingAssets.length > 0 && (
            <div className="parts-warning" style={{ marginBottom: 8 }}>
              <AlertTriangle size={13} />
              <span>
                พบ {blenderReadiness.missingAssets.length} asset ที่ยังไม่มีไฟล์ในเครื่อง (จะข้าม texture ที่หาย)
              </span>
            </div>
          )}

          {blenderNote && (
            <div className="save-pill" style={{ whiteSpace: 'normal', marginBottom: 8 }}>
              {blenderNote}
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <button
              type="button"
              className="header-btn is-primary"
              style={{ width: '100%', justifyContent: 'center' }}
              onClick={() => void handleExportRenderPackage()}
              disabled={exportingGlb}
            >
              <Sparkles size={14} />
              <span>{exportingGlb ? 'กำลังสร้าง...' : 'Easy Render Package (.glb + .py)'}</span>
            </button>
            <button
              type="button"
              className="header-btn"
              style={{ width: '100%', justifyContent: 'center' }}
              onClick={() => void handleExportBlenderGlb()}
              disabled={exportingGlb}
            >
              <Box size={14} />
              <span>Export .glb Only</span>
            </button>
          </div>
          <p className="home-subtitle" style={{ fontSize: 11, marginTop: 8, lineHeight: 1.45 }}>
            1. กด Easy Render Package → 2. เปิด Blender (Scripting) → 3. เปิดไฟล์ .py แล้วกด Run ▶ และ F12
          </p>
        </div>
      </aside>

      <main className="export-preview-area">
        <div className="export-preview-header">
          <span>
            <Camera size={14} style={{ verticalAlign: '-2px', marginRight: 6 }} />
            Render Studio Preview ({RENDER_PRESETS[preset].label} · {quality.toUpperCase()})
          </span>
          <span>{rendering ? 'Rendering preview...' : `${scene.objects.length} objects`}</span>
        </div>

        <div className={`export-preview-frame ${background === 'transparent' ? 'is-checker' : ''}`}>
          {previewUrl ? (
            <img src={previewUrl} alt="Render Studio PNG preview" />
          ) : (
            <div className="home-empty">กำลังสร้างพรีวิว...</div>
          )}
        </div>
      </main>
    </div>
  );
}

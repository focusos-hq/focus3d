import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Camera, Download, FileSpreadsheet, FileText, RefreshCw } from 'lucide-react';
import type { AssetStore } from '../assets/assetStore';
import { deriveProductionParts } from '../parts/partsHelper';
import {
  renderSceneToPngDataUrl,
  type ExportBackground,
  type ExportCameraAngle,
  type ExportResolution,
} from './exportPng';
import { downloadPartsCsv, exportProductionPdf } from './exportProduction';
import type { SceneState } from '../types/scene';

interface ExportPanelProps {
  scene: SceneState;
  assetStore: AssetStore;
}

export function ExportPanel({ scene, assetStore }: ExportPanelProps) {
  const [resolution, setResolution] = useState<ExportResolution>('4k');
  const [background, setBackground] = useState<ExportBackground>('studio');
  const [cameraAngle, setCameraAngle] = useState<ExportCameraAngle>('iso');
  const [showGrid, setShowGrid] = useState(false);
  const [keyLight, setKeyLight] = useState(1.1);
  const [fillLight, setFillLight] = useState(0.85);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [rendering, setRendering] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const incompleteCount = useMemo(
    () => deriveProductionParts(scene.objects, scene.groups).filter((p) => p.isIncomplete).length,
    [scene.objects, scene.groups],
  );

  const generatePreview = useCallback(async () => {
    setRendering(true);
    try {
      const url = await renderSceneToPngDataUrl(
        scene,
        assetStore,
        { resolution, background, cameraAngle, showGrid, keyLight, fillLight },
        0.25,
      );
      setPreviewUrl(url);
    } finally {
      setRendering(false);
    }
  }, [scene, assetStore, resolution, background, cameraAngle, showGrid, keyLight, fillLight]);

  useEffect(() => {
    void generatePreview();
  }, [generatePreview]);

  const handleDownloadPng = async () => {
    setExporting(true);
    setExportError(null);
    try {
      const dataUrl = await renderSceneToPngDataUrl(
        scene,
        assetStore,
        { resolution, background, cameraAngle, showGrid, keyLight, fillLight },
        1,
      );
      const a = document.createElement('a');
      a.href = dataUrl;
      const safeName =
        (scene.projectName || 'focus-3d-render').replace(/[^\w\s-]/g, '').trim() ||
        'focus-3d-render';
      a.download = `${safeName}-${resolution}.png`;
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

  return (
    <div className="export-layout">
      <aside className="panel panel-left">
        <div className="panel-section">
          <div className="panel-title">PNG Export Settings</div>

          <label className="field">
            <span>Resolution</span>
            <select
              className="sort-select"
              value={resolution}
              onChange={(e) => setResolution(e.target.value as ExportResolution)}
            >
              <option value="4k">4K UHD (3840 × 2160)</option>
              <option value="hd">Full HD (1920 × 1080)</option>
              <option value="square">Square 2K (2048 × 2048)</option>
            </select>
          </label>

          <label className="field">
            <span>Camera Framing</span>
            <select
              className="sort-select"
              value={cameraAngle}
              onChange={(e) => setCameraAngle(e.target.value as ExportCameraAngle)}
            >
              <option value="iso">Isometric (3/4 View)</option>
              <option value="front">Front View</option>
              <option value="side">Side View</option>
              <option value="top">Top View</option>
            </select>
          </label>

          <label className="field">
            <span>Background</span>
            <select
              className="sort-select"
              value={background}
              onChange={(e) => setBackground(e.target.value as ExportBackground)}
            >
              <option value="studio">Light Studio (#F1F5F9)</option>
              <option value="white">Pure White (#FFFFFF)</option>
              <option value="transparent">Transparent (Alpha)</option>
            </select>
          </label>

          <label className="field">
            <span>Key Light ({keyLight.toFixed(2)})</span>
            <input
              type="range"
              min={0.2}
              max={2}
              step={0.05}
              value={keyLight}
              onChange={(e) => setKeyLight(Number(e.target.value))}
            />
          </label>

          <label className="field">
            <span>Fill Light ({fillLight.toFixed(2)})</span>
            <input
              type="range"
              min={0.2}
              max={1.5}
              step={0.05}
              value={fillLight}
              onChange={(e) => setFillLight(Number(e.target.value))}
            />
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
                {exporting ? 'กำลังเรนเดอร์...' : `ดาวน์โหลด PNG (${resolution.toUpperCase()})`}
              </span>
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
      </aside>

      <main className="export-preview-area">
        <div className="export-preview-header">
          <span>
            <Camera size={14} style={{ verticalAlign: '-2px', marginRight: 6 }} />
            Clean Camera Preview (ไม่มีเส้นแกน/กรอบเลือก)
          </span>
          <span>{rendering ? 'Rendering preview...' : `${scene.objects.length} objects`}</span>
        </div>

        <div className={`export-preview-frame ${background === 'transparent' ? 'is-checker' : ''}`}>
          {previewUrl ? (
            <img src={previewUrl} alt="High-res PNG export preview" />
          ) : (
            <div className="home-empty">กำลังสร้างพรีวิว...</div>
          )}
        </div>
      </main>
    </div>
  );
}

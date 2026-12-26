import type { AssetStore } from '../assets/assetStore';
import { deriveProductionParts } from '../parts/partsHelper';
import { renderSceneToPngDataUrl } from './exportPng';
import type { SceneState } from '../types/scene';

function escapeCsv(value: string | number): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildPartsCsv(scene: SceneState): string {
  const rows = deriveProductionParts(scene.objects, scene.groups);
  const header = [
    'Part ID',
    'Name',
    'Assembly',
    'Size (m)',
    'Qty',
    'Material',
    'Notes',
    'Spec Status',
  ];
  const lines = [
    header.map(escapeCsv).join(','),
    ...rows.map((r) =>
      [
        r.partId,
        r.name,
        r.groupName,
        r.sizeLabel,
        r.qty,
        r.material,
        r.notes,
        r.isIncomplete ? 'INCOMPLETE' : 'OK',
      ]
        .map(escapeCsv)
        .join(','),
    ),
  ];
  return '\uFEFF' + lines.join('\r\n');
}

export function downloadPartsCsv(scene: SceneState): void {
  const csv = buildPartsCsv(scene);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName =
    (scene.projectName || 'focus-3d-parts').replace(/[^\w\s-]/g, '').trim() || 'focus-3d-parts';
  a.href = url;
  a.download = `${safeName}-parts.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function exportProductionPdf(
  scene: SceneState,
  assetStore: AssetStore,
): Promise<void> {
  const angles = [
    { key: 'iso', label: 'Isometric (3/4)' },
    { key: 'front', label: 'Front View' },
    { key: 'side', label: 'Side View' },
    { key: 'top', label: 'Top View (Plan)' },
  ] as const;

  const viewImages = await Promise.all(
    angles.map(async (a) => ({
      label: a.label,
      src: await renderSceneToPngDataUrl(
        scene,
        assetStore,
        {
          resolution: 'hd',
          background: 'white',
          cameraAngle: a.key,
          showGrid: a.key === 'top',
        },
        0.5,
      ),
    })),
  );

  const parts = deriveProductionParts(scene.objects, scene.groups);
  const incompleteCount = parts.filter((p) => p.isIncomplete).length;

  const win = window.open('', '_blank', 'width=1024,height=768');
  if (!win) {
    throw new Error('เบราว์เซอร์บล็อก popup สำหรับพิมพ์ PDF — กรุณาอนุญาต popup แล้วลองอีกครั้ง');
  }

  const viewsHtml = viewImages
    .map(
      (v) => `
      <div class="view-card">
        <div class="view-label">${escapeHtml(v.label)}</div>
        <img src="${v.src}" alt="${escapeHtml(v.label)}" />
      </div>`,
    )
    .join('');

  const rowsHtml = parts
    .map(
      (p) => `
      <tr class="${p.isIncomplete ? 'row-warn' : ''}">
        <td>${escapeHtml(p.partId)}</td>
        <td>${escapeHtml(p.name)}</td>
        <td>${escapeHtml(p.groupName)}</td>
        <td>${escapeHtml(p.sizeLabel)}</td>
        <td style="text-align:center">${p.qty}</td>
        <td>${escapeHtml(p.material)}</td>
        <td>${escapeHtml(p.notes)}</td>
        <td>${p.isIncomplete ? '<span class="badge-warn">Incomplete</span>' : '<span class="badge-ok">OK</span>'}</td>
      </tr>`,
    )
    .join('');

  win.document.write(`<!doctype html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(scene.projectName)} — Production Sheet</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #0f172a; margin: 24px; }
    h1 { margin: 0 0 4px; font-size: 20px; }
    .meta { font-size: 12px; color: #475569; margin-bottom: 16px; }
    .warn-box { padding: 10px 12px; background: #fffbeb; border: 1px solid #fcd34d; color: #92400e; border-radius: 6px; font-size: 12px; margin-bottom: 16px; }
    .views-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; margin-bottom: 20px; }
    .view-card { border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px; break-inside: avoid; }
    .view-label { font-size: 11px; font-weight: 600; color: #334155; margin-bottom: 6px; }
    .view-card img { width: 100%; height: auto; display: block; border-radius: 4px; }
    h2 { font-size: 15px; margin: 0 0 8px; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; }
    th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
    th { background: #f1f5f9; font-weight: 600; }
    tr.row-warn { background: #fffbeb; }
    .badge-warn { color: #b45309; font-weight: 600; }
    .badge-ok { color: #15803d; font-weight: 600; }
    @media print { body { margin: 12mm; } }
  </style>
</head>
<body>
  <h1>${escapeHtml(scene.projectName)} — Production Sheet</h1>
  <div class="meta">
    Floor: ${scene.floor.width}m × ${scene.floor.depth}m · Parts: ${parts.length} · Revision: ${scene.revision} · Generated: ${new Date().toLocaleString('th-TH')}
  </div>
  ${
    incompleteCount > 0
      ? `<div class="warn-box">⚠️ พบชิ้นส่วนที่ข้อมูลผลิตไม่ครบ ${incompleteCount} รายการ (ขาด Part ID หรือ Material)</div>`
      : ''
  }
  <div class="views-grid">${viewsHtml}</div>
  <h2>Production Parts List</h2>
  <table>
    <thead>
      <tr>
        <th>Part ID</th><th>Name</th><th>Assembly</th><th>Size (m)</th><th>Qty</th><th>Material</th><th>Notes</th><th>Status</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <script>window.onload = () => { setTimeout(() => window.print(), 250); };</script>
</body>
</html>`);
  win.document.close();
}

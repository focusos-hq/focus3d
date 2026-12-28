import * as THREE from 'three';
import { COOKIE_FLAVOR_COLORS, type CookieContentsSpec } from '../types/scene';
export { COOKIE_FLAVOR_COLORS };

let sharedCookieTex: THREE.CanvasTexture | null = null;
let sharedCookieGeo: THREE.BufferGeometry | null = null;

function getCookieTexture(): THREE.CanvasTexture {
  if (sharedCookieTex) return sharedCookieTex;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);

    // Baked crumb speckles & subtle cracks (neutral grayscale so material.color tints cleanly)
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < 650; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 0.8 + rand() * 3.2;
      const shade = Math.floor(205 + rand() * 48);
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.strokeStyle = 'rgba(130, 120, 110, 0.35)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 24; i++) {
      let x = rand() * size;
      let y = rand() * size;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let s = 0; s < 4; s++) {
        x += (rand() - 0.5) * 28;
        y += (rand() - 0.5) * 28;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // Subtle dark baked chip / cranberry flecks (V2-069 photorealistic detail)
    for (let i = 0; i < 18; i++) {
      const cx = rand() * size;
      const cy = rand() * size;
      const rx = 3.5 + rand() * 4.5;
      const ry = 2.8 + rand() * 3.8;
      ctx.fillStyle = 'rgba(95, 75, 65, 0.55)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  sharedCookieTex = tex;
  return tex;
}

function getPlumpCookieGeometry(): THREE.BufferGeometry {
  if (sharedCookieGeo) return sharedCookieGeo;
  const geo = new THREE.SphereGeometry(0.145, 16, 12);
  // Slightly flatten vertically for plump baked mini-cookie silhouette
  geo.scale(1.0, 0.72, 1.0);
  sharedCookieGeo = geo;
  return geo;
}

interface CookieSlot {
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
  scale: number;
  toneOffset: number;
  mixGroup: number;
}

function buildDeterministicCookieLayout(): CookieSlot[] {
  const slots: CookieSlot[] = [];
  let seed = 4207;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // 5 organic layers inside normalized cylinder [-0.5..+0.5]
  const layers = [
    { y: -0.37, ringR: 0.23, count: 6, center: true },
    { y: -0.19, ringR: 0.24, count: 7, center: true },
    { y: -0.01, ringR: 0.235, count: 7, center: true },
    { y: 0.17, ringR: 0.23, count: 6, center: true },
    { y: 0.34, ringR: 0.21, count: 5, center: true },
  ];

  layers.forEach((layer, layerIdx) => {
    if (layer.center) {
      slots.push({
        x: (rand() - 0.5) * 0.05,
        y: layer.y + (rand() - 0.5) * 0.03,
        z: (rand() - 0.5) * 0.05,
        rx: (rand() - 0.5) * 0.9,
        ry: rand() * Math.PI * 2,
        rz: (rand() - 0.5) * 0.9,
        scale: 0.94 + rand() * 0.14,
        toneOffset: (rand() - 0.5) * 0.14,
        mixGroup: Math.floor(rand() * 3),
      });
    }
    for (let i = 0; i < layer.count; i++) {
      const baseAngle = (i / layer.count) * Math.PI * 2 + layerIdx * 0.45;
      const angle = baseAngle + (rand() - 0.5) * 0.22;
      const r = layer.ringR + (rand() - 0.5) * 0.035;
      slots.push({
        x: Math.cos(angle) * r,
        y: layer.y + (rand() - 0.5) * 0.04,
        z: Math.sin(angle) * r,
        rx: (rand() - 0.5) * 1.1,
        ry: rand() * Math.PI * 2,
        rz: (rand() - 0.5) * 1.1,
        scale: 0.9 + rand() * 0.18,
        toneOffset: (rand() - 0.5) * 0.16,
        mixGroup: (i + layerIdx) % 3,
      });
    }
  });

  return slots;
}

const COOKIE_LAYOUT = buildDeterministicCookieLayout();

function resolveBaseHex(spec: CookieContentsSpec): string {
  if (spec.flavor === 'custom') return spec.customColor || '#d59b52';
  if (spec.flavor === 'mixed') return COOKIE_FLAVOR_COLORS.golden.hex;
  return COOKIE_FLAVOR_COLORS[spec.flavor].hex;
}

export function buildCookieContentsInstancedMesh(
  spec: CookieContentsSpec,
): THREE.InstancedMesh {
  const geo = getPlumpCookieGeometry();
  const tex = getCookieTexture();
  const mat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: tex,
    bumpMap: tex,
    bumpScale: 0.0018,
    roughness: 0.82,
    metalness: 0.02,
  });

  const maxCount = COOKIE_LAYOUT.length;
  const inst = new THREE.InstancedMesh(geo, mat, maxCount);
  inst.name = '__cookie_contents';
  inst.castShadow = true;
  inst.receiveShadow = true;

  updateCookieContentsInstancedMesh(inst, spec);
  return inst;
}

export function updateCookieContentsInstancedMesh(
  inst: THREE.InstancedMesh,
  spec: CookieContentsSpec,
): void {
  const visibleCount =
    spec.fillLevel === 'empty'
      ? 0
      : spec.fillLevel === 'half'
        ? Math.ceil(COOKIE_LAYOUT.length * 0.52)
        : COOKIE_LAYOUT.length;

  inst.count = visibleCount;
  inst.visible = visibleCount > 0;

  const dummy = new THREE.Object3D();
  const baseColor = new THREE.Color(resolveBaseHex(spec));
  const mixedPalette = [
    new THREE.Color(COOKIE_FLAVOR_COLORS.golden.hex),
    new THREE.Color(COOKIE_FLAVOR_COLORS.cocoa.hex),
    new THREE.Color(COOKIE_FLAVOR_COLORS['red-velvet'].hex),
  ];
  const color = new THREE.Color();

  for (let i = 0; i < visibleCount; i++) {
    const slot = COOKIE_LAYOUT[i];
    dummy.position.set(slot.x, slot.y, slot.z);
    dummy.rotation.set(slot.rx, slot.ry, slot.rz);
    dummy.scale.setScalar(slot.scale);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);

    if (spec.flavor === 'mixed') {
      color.copy(mixedPalette[slot.mixGroup]);
    } else {
      color.copy(baseColor);
    }
    color.offsetHSL(0, 0, slot.toneOffset * 0.25);
    inst.setColorAt(i, color);
  }

  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
}

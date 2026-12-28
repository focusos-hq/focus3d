import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { addArtworkOverlaysAsync } from '../assets/artworkOverlay';
import { buildCookieContentsInstancedMesh } from '../scene/cookieContents';
import type { AssetStore } from '../assets/assetStore';
import type { SceneObject, SceneState } from '../types/scene';

export interface BlenderExportReport {
  exportedObjects: number;
  missingAssets: string[];
  notes: string[];
}

function createExportGeometry(kind: SceneObject['kind']): THREE.BufferGeometry {
  switch (kind) {
    case 'cylinder':
      return new THREE.CylinderGeometry(0.5, 0.5, 1, 48);
    case 'sphere':
      return new THREE.SphereGeometry(0.5, 36, 28);
    case 'torus':
      return new THREE.TorusGeometry(0.42, 0.08, 24, 56);
    case 'plane':
      return new THREE.BoxGeometry(1, 1, 0.06);
    case 'model':
    case 'box':
    default:
      return new THREE.BoxGeometry(1, 1, 1);
  }
}

function loadTextureAsync(loader: THREE.TextureLoader, url: string): Promise<THREE.Texture> {
  return new Promise((resolve, reject) => {
    loader.load(
      url,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        resolve(tex);
      },
      undefined,
      (err) => reject(err),
    );
  });
}

function loadGltfAsync(loader: GLTFLoader, url: string): Promise<THREE.Group> {
  return new Promise((resolve, reject) => {
    loader.load(url, (gltf) => resolve(gltf.scene), undefined, (err) => reject(err));
  });
}

export function inspectBlenderExportReadiness(
  sceneState: SceneState,
  assetStore: AssetStore,
): BlenderExportReport {
  const missingAssets: string[] = [];
  let exportedObjects = 0;

  for (const obj of sceneState.objects) {
    if (obj.visible === false) continue;
    exportedObjects += 1;
    if (obj.assetRef && !assetStore.getObjectUrl(obj.assetRef)) {
      missingAssets.push(`${obj.name} (${obj.assetRef})`);
    }
    if (obj.artworks?.body?.assetRef && !assetStore.getObjectUrl(obj.artworks.body.assetRef)) {
      missingAssets.push(`${obj.name} · Body Wrap`);
    }
    if (obj.artworks?.lid?.assetRef && !assetStore.getObjectUrl(obj.artworks.lid.assetRef)) {
      missingAssets.push(`${obj.name} · Lid Artwork`);
    }
  }

  return {
    exportedObjects,
    missingAssets,
    notes: [
      'หน่วยขนาดเป็น Meter ตรงสเกลจริง (เช่น HC8010 Ø80×H100mm = 0.08×0.10m)',
      'ฉลาก Body/Lid และ Opacity ถูกส่งออกเป็น Mesh + Texture แยกบนตัวสินค้า',
      'วัสดุ Clear PET ใน Blender ควรปรับ Transmission / IOR เพิ่มใน Shader Editor หรือใช้ Blender Studio Template (V2-053)',
    ],
  };
}

export async function exportSceneToBlenderGlb(
  sceneState: SceneState,
  assetStore: AssetStore,
  selectedIds?: string[],
): Promise<BlenderExportReport> {
  const targetObjects =
    selectedIds && selectedIds.length > 0
      ? sceneState.objects.filter((o) => selectedIds.includes(o.id))
      : sceneState.objects;
  const scopedState: SceneState = { ...sceneState, objects: targetObjects };
  const report = inspectBlenderExportReadiness(scopedState, assetStore);
  const exportScene = new THREE.Scene();
  exportScene.name = sceneState.projectName || 'Focus3D_Export';

  const gltfLoader = new GLTFLoader();
  const textureLoader = new THREE.TextureLoader();
  const disposables: Array<{ dispose: () => void }> = [];

  for (const obj of targetObjects) {
    if (obj.visible === false) continue;
    const assetUrl = obj.assetRef ? assetStore.getObjectUrl(obj.assetRef) : undefined;

    if (obj.kind === 'model' && assetUrl) {
      try {
        const model = await loadGltfAsync(gltfLoader, assetUrl);
        model.name = obj.name;
        model.position.set(obj.position.x, obj.position.y, obj.position.z);
        model.rotation.set(
          THREE.MathUtils.degToRad(obj.rotation.x),
          THREE.MathUtils.degToRad(obj.rotation.y),
          THREE.MathUtils.degToRad(obj.rotation.z),
        );
        model.scale.set(obj.scale.x, obj.scale.y, obj.scale.z);
        model.traverse((child) => {
          const m = child as THREE.Mesh;
          if (m.isMesh) {
            if (m.geometry) disposables.push(m.geometry);
            if (Array.isArray(m.material)) {
              m.material.forEach((mat) => disposables.push(mat));
            } else if (m.material) {
              disposables.push(m.material);
            }
          }
        });
        exportScene.add(model);
        continue;
      } catch {
        // fallback to primitive below
      }
    }

    if (obj.contents) {
      const group = new THREE.Group();
      group.name = obj.name;
      group.position.set(obj.position.x, obj.position.y, obj.position.z);
      group.rotation.set(
        THREE.MathUtils.degToRad(obj.rotation.x),
        THREE.MathUtils.degToRad(obj.rotation.y),
        THREE.MathUtils.degToRad(obj.rotation.z),
      );
      group.scale.set(obj.scale.x, obj.scale.y, obj.scale.z);
      const inst = buildCookieContentsInstancedMesh(obj.contents);
      const m4 = new THREE.Matrix4();
      const cColor = new THREE.Color();
      for (let i = 0; i < inst.count; i++) {
        inst.getMatrixAt(i, m4);
        if (inst.instanceColor) inst.getColorAt(i, cColor);
        const cMat = new THREE.MeshStandardMaterial({
          color: cColor.clone(),
          roughness: 0.84,
          metalness: 0.02,
        });
        const cookie = new THREE.Mesh(inst.geometry, cMat);
        cookie.name = `Cookie_${i + 1}`;
        cookie.applyMatrix4(m4);
        group.add(cookie);
        disposables.push(cMat);
      }
      (inst.material as THREE.Material).dispose();
      exportScene.add(group);
      continue;
    }

    const geo = createExportGeometry(obj.kind);
    let tex: THREE.Texture | null = null;
    if (assetUrl && obj.kind !== 'model') {
      try {
        tex = await loadTextureAsync(textureLoader, assetUrl);
        disposables.push(tex);
      } catch {
        tex = null;
      }
    }

    const finish = obj.finish ?? 'matte';
    const mat = new THREE.MeshStandardMaterial({
      name: `${obj.name}_Mat`,
      color: tex ? '#ffffff' : obj.color,
      map: tex,
      roughness: finish === 'clear' ? 0.08 : finish === 'glossy' ? 0.16 : 0.72,
      metalness: finish === 'glossy' ? 0.1 : 0.04,
      transparent: finish === 'clear',
      opacity: finish === 'clear' ? 0.36 : 1.0,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = obj.name;
    mesh.position.set(obj.position.x, obj.position.y, obj.position.z);
    mesh.rotation.set(
      THREE.MathUtils.degToRad(obj.rotation.x),
      THREE.MathUtils.degToRad(obj.rotation.y),
      THREE.MathUtils.degToRad(obj.rotation.z),
    );
    mesh.scale.set(obj.scale.x, obj.scale.y, obj.scale.z);

    await addArtworkOverlaysAsync(mesh, obj, assetStore, textureLoader, disposables);
    exportScene.add(mesh);
    disposables.push(geo, mat);
  }

  // Export configured directional lights as glTF punctual lights
  if (sceneState.lighting) {
    const isPackaging = sceneState.workspace === 'packaging';
    const radius = isPackaging ? 0.9 : 9.0;
    const addDirLight = (
      name: string,
      cfg: NonNullable<SceneState['lighting']>['key'],
    ) => {
      if (!cfg.enabled) return;
      const light = new THREE.DirectionalLight(cfg.color, cfg.intensity);
      light.name = name;
      const rad = THREE.MathUtils.degToRad(cfg.angleDeg);
      light.position.set(
        Math.sin(rad) * radius,
        cfg.elevation * (isPackaging ? 1 : 9),
        Math.cos(rad) * radius,
      );
      exportScene.add(light);
    };
    addDirLight('KeyLight', sceneState.lighting.key);
    addDirLight('FillLight', sceneState.lighting.fill);
    addDirLight('RimLight', sceneState.lighting.rim);
  }

  const exporter = new GLTFExporter();
  const glbBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    exporter.parse(
      exportScene,
      (result) => {
        if (result instanceof ArrayBuffer) {
          resolve(result);
        } else {
          reject(new Error('GLTFExporter did not return binary ArrayBuffer'));
        }
      },
      (err) => reject(err instanceof Error ? err : new Error(String(err))),
      { binary: true },
    );
  });

  const blob = new Blob([glbBuffer], { type: 'model/gltf-binary' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName =
    (sceneState.projectName || 'focus-3d-blender').replace(/[^\w\s-]/g, '').trim() ||
    'focus-3d-blender';
  a.href = url;
  a.download = `${safeName}-blender.glb`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  for (const item of disposables) {
    item.dispose();
  }

  return report;
}

export async function exportBlenderRenderPackage(
  sceneState: SceneState,
  assetStore: AssetStore,
  preset: 'soft_product' | 'bright_clean' | 'warm_premium' | 'rim_light' = 'soft_product',
  selectedIds?: string[],
): Promise<BlenderExportReport> {
  const report = await exportSceneToBlenderGlb(sceneState, assetStore, selectedIds);
  const safeName =
    (sceneState.projectName || 'focus-3d-blender').replace(/[^\w\s-]/g, '').trim() ||
    'focus-3d-blender';
  const glbFilename = `${safeName}-blender.glb`;

  const autoScript = `"""
Focus 3D Easy Render Auto-Setup (V2-055)
1. Open Blender -> Scripting -> Open this .py file -> Run Script (Play button)
2. Press F12 to render!
"""
import os
import bpy
import mathutils

GLB_FILE = os.path.join(os.path.dirname(bpy.data.filepath) if bpy.data.filepath else os.path.expanduser("~/Downloads"), "${glbFilename}")
PRESET = "${preset}"

bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)

if os.path.exists(GLB_FILE):
    bpy.ops.import_scene.gltf(filepath=GLB_FILE)
else:
    print("Please select GLB manually via File > Import > glTF 2.0:", GLB_FILE)

# Upgrade clear PET materials automatically (no manual shader nodes needed)
for mat in bpy.data.materials:
    if not mat.use_nodes:
        continue
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf and mat.blend_method in ("BLEND", "HASHED") and "artwork" not in mat.name.lower():
        if "Transmission Weight" in bsdf.inputs:
            bsdf.inputs["Transmission Weight"].default_value = 0.92
        if "IOR" in bsdf.inputs:
            bsdf.inputs["IOR"].default_value = 1.49
        if "Roughness" in bsdf.inputs:
            bsdf.inputs["Roughness"].default_value = 0.05
        if "Alpha" in bsdf.inputs:
            bsdf.inputs["Alpha"].default_value = 1.0

# Curved studio floor
bpy.ops.mesh.primitive_plane_add(size=1.4, location=(0, 0, 0))
floor = bpy.context.active_object
floor.name = "Studio_Floor"
mat_f = bpy.data.materials.new("Studio_Floor_Mat")
mat_f.use_nodes = True
floor.data.materials.append(mat_f)

# Key / Fill / Rim lights
def add_light(name, energy, color, size, loc):
    ld = bpy.data.lights.new(name=name, type="AREA")
    ld.energy = energy
    ld.color = color
    ld.size = size
    lo = bpy.data.objects.new(name, ld)
    lo.location = loc
    bpy.context.collection.objects.link(lo)
    lo.rotation_euler = mathutils.Vector((-loc[0], -loc[1], 0.05 - loc[2])).to_track_quat("-Z", "Y").to_euler()

add_light("Key_Light", 24.0, (1.0, 1.0, 1.0), 0.55, (0.45, -0.55, 0.65))
add_light("Fill_Light", 10.0, (0.94, 0.96, 1.0), 0.8, (-0.6, -0.4, 0.45))
add_light("Rim_Light", 14.0, (0.90, 0.93, 1.0), 0.35, (-0.35, 0.65, 0.55))

bpy.ops.object.camera_add(location=(0.24, -0.28, 0.17))
cam = bpy.context.active_object
cam.rotation_euler = mathutils.Vector((-0.24, 0.28, 0.05 - 0.17)).to_track_quat("-Z", "Y").to_euler()
cam.data.lens = 50
bpy.context.scene.camera = cam

bpy.context.scene.render.engine = "CYCLES"
bpy.context.scene.cycles.samples = 128
bpy.context.scene.render.resolution_x = 2048
bpy.context.scene.render.resolution_y = 2048
print("Focus 3D Easy Render setup complete! Press F12 to render.")
`;

  const blob = new Blob([autoScript], { type: 'text/x-python' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeName}-blender-auto.py`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  return report;
}

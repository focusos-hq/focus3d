"""
Focus 3D Mockup Studio — Blender Studio Template Generator (V2-053)
Run inside Blender's Scripting tab or via:
  blender --python blender_studio_template.py
"""

import math
import bpy


LIGHTING_PRESETS = {
    "soft_product": {
        "world_strength": 0.45,
        "world_color": (0.95, 0.96, 0.99),
        "key": {"energy": 24.0, "color": (1.0, 1.0, 1.0), "size": 0.55, "loc": (0.45, -0.55, 0.65)},
        "fill": {"energy": 10.0, "color": (0.94, 0.96, 1.0), "size": 0.8, "loc": (-0.6, -0.4, 0.45)},
        "rim": {"energy": 14.0, "color": (0.90, 0.93, 1.0), "size": 0.35, "loc": (-0.35, 0.65, 0.55)},
    },
    "bright_clean": {
        "world_strength": 0.75,
        "world_color": (1.0, 1.0, 1.0),
        "key": {"energy": 30.0, "color": (1.0, 1.0, 1.0), "size": 0.7, "loc": (0.35, -0.6, 0.75)},
        "fill": {"energy": 18.0, "color": (1.0, 1.0, 1.0), "size": 0.9, "loc": (-0.55, -0.5, 0.5)},
        "rim": {"energy": 10.0, "color": (1.0, 1.0, 1.0), "size": 0.45, "loc": (0.0, 0.7, 0.6)},
    },
    "warm_premium": {
        "world_strength": 0.38,
        "world_color": (0.99, 0.95, 0.90),
        "key": {"energy": 28.0, "color": (1.0, 0.93, 0.84), "size": 0.45, "loc": (0.55, -0.45, 0.6)},
        "fill": {"energy": 8.0, "color": (1.0, 0.95, 0.86), "size": 0.75, "loc": (-0.55, -0.35, 0.4)},
        "rim": {"energy": 16.0, "color": (1.0, 0.88, 0.75), "size": 0.3, "loc": (-0.4, 0.6, 0.5)},
    },
    "rim_light": {
        "world_strength": 0.22,
        "world_color": (0.88, 0.90, 0.96),
        "key": {"energy": 18.0, "color": (0.98, 0.99, 1.0), "size": 0.4, "loc": (0.5, -0.45, 0.55)},
        "fill": {"energy": 6.0, "color": (0.85, 0.88, 0.95), "size": 0.7, "loc": (-0.55, -0.35, 0.35)},
        "rim": {"energy": 32.0, "color": (0.82, 0.87, 1.0), "size": 0.25, "loc": (-0.25, 0.7, 0.5)},
    },
}


def clear_default_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)


def create_curved_studio_backdrop():
    bpy.ops.mesh.primitive_plane_add(size=1.2, location=(0, 0, 0))
    plane = bpy.context.active_object
    plane.name = "Studio_Cyclorama"

    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="DESELECT")
    bpy.ops.object.mode_set(mode="OBJECT")

    # Extrude back edge up and bevel for seamless curved studio floor
    mesh = plane.data
    for v in mesh.vertices:
        if v.co.y > 0:
            v.select = True
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.extrude_region_move(TRANSFORM_OT_translate={"value": (0, 0, 0.75)})
    bpy.ops.mesh.select_all(action="DESELECT")
    bpy.ops.object.mode_set(mode="OBJECT")

    for e in mesh.edges:
        v0, v1 = mesh.vertices[e.vertices[0]], mesh.vertices[e.vertices[1]]
        if v0.co.y > 0.4 and v1.co.y > 0.4 and abs(v0.co.z) < 0.01 and abs(v1.co.z) < 0.01:
            e.select = True
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.bevel(offset=0.25, segments=12, affect="EDGES")
    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.ops.object.shade_smooth()

    mat = bpy.data.materials.new(name="Studio_Backdrop_Mat")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (0.94, 0.95, 0.98, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.85
    plane.data.materials.append(mat)
    return plane


def add_area_light(name, cfg, target=(0, 0, 0.05)):
    light_data = bpy.data.lights.new(name=name, type="AREA")
    light_data.energy = cfg["energy"]
    light_data.color = cfg["color"]
    light_data.size = cfg["size"]
    light_obj = bpy.data.objects.new(name=name, object_data=light_data)
    light_obj.location = cfg["loc"]
    bpy.context.collection.objects.link(light_obj)

    # Point toward product center
    direction = (
        target[0] - cfg["loc"][0],
        target[1] - cfg["loc"][1],
        target[2] - cfg["loc"][2],
    )
    rot_quat = light_obj.matrix_world.to_quaternion()
    import mathutils
    light_obj.rotation_euler = mathutils.Vector(direction).to_track_quat("-Z", "Y").to_euler()
    return light_obj


def setup_studio(preset_name="soft_product"):
    clear_default_scene()
    create_curved_studio_backdrop()

    preset = LIGHTING_PRESETS.get(preset_name, LIGHTING_PRESETS["soft_product"])
    add_area_light("Studio_Key_Light", preset["key"])
    add_area_light("Studio_Fill_Light", preset["fill"])
    add_area_light("Studio_Rim_Light", preset["rim"])

    # Camera framed for HC8010 (Ø80x100mm)
    bpy.ops.object.camera_add(location=(0.24, -0.28, 0.17))
    cam = bpy.context.active_object
    cam.name = "Studio_Camera"
    import mathutils
    direction = mathutils.Vector((0 - 0.24, 0 - (-0.28), 0.05 - 0.17))
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    cam.data.lens = 50
    bpy.context.scene.camera = cam

    # World & Color Management
    world = bpy.data.worlds.get("World") or bpy.data.worlds.new("World")
    bpy.context.scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (*preset["world_color"], 1.0)
        bg.inputs["Strength"].default_value = preset["world_strength"]

    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 128
    scene.render.resolution_x = 2048
    scene.render.resolution_y = 2048


def import_focus3d_glb(filepath):
    bpy.ops.import_scene.gltf(filepath=filepath)
    print(f"Imported Focus 3D GLB: {filepath}")


if __name__ == "__main__":
    setup_studio("soft_product")

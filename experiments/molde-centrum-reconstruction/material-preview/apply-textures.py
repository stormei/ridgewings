"""Apply metric UVs to the existing Storgata 33 fit, without editing its geometry."""
import sys
from pathlib import Path

import bpy

original, render, copper, output = map(Path, sys.argv[sys.argv.index("--")+1:])
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=str(original))
material_specs = {
    "Red painted masonry": (render, 3.0),
    "Weathered copper": (copper, 4.0),
}
for name, (image_path, _) in material_specs.items():
    material = bpy.data.materials.get(name)
    if material is None or not material.use_nodes:
        raise ValueError(f"Expected existing material {name}")
    shader = next(node for node in material.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
    image = bpy.data.images.load(str(image_path), check_existing=True)
    image.colorspace_settings.name = "sRGB"
    image.pack()
    texture = material.node_tree.nodes.new("ShaderNodeTexImage")
    texture.image = image
    texture.label = f"Photograph-guided AI albedo | {material_specs[name][1]:g} m"
    texture.extension = "REPEAT"
    material.node_tree.links.new(texture.outputs["Color"], shader.inputs["Base Color"])

used = set()
for obj in bpy.context.scene.objects:
    if obj.type != "MESH":
        continue
    mesh = obj.data
    uv = mesh.uv_layers.active or mesh.uv_layers.new(name="UVMap")
    for face in mesh.polygons:
        name = mesh.materials[face.material_index].name
        if name not in material_specs:
            continue
        _, tile_m = material_specs[name]
        used.add(name)
        nx, ny, _ = face.normal
        for index in face.loop_indices:
            x, y, z = mesh.vertices[mesh.loops[index].vertex_index].co
            if name == "Red painted masonry":
                horizontal = (-ny*x + nx*y) / max((nx*nx+ny*ny)**.5, 1e-8)
                uv.data[index].uv = (horizontal/tile_m, z/tile_m)
            else:
                uv.data[index].uv = (x/tile_m, y/tile_m)

if used != material_specs.keys():
    raise ValueError(f"Missing mapped surfaces: {material_specs.keys()-used}")
bpy.ops.export_scene.gltf(filepath=str(output), export_format="GLB", export_animations=False)

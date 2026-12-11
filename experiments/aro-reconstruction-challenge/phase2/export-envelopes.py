"""Validate Blender solids and export selected triangles for Flightline."""
import json
import sys
from pathlib import Path

import bmesh
import bpy


def export(identifier, components, materials):
    parts={str(i):[] for i in range(len(materials))}
    checks=[]
    for i, component in enumerate(components):
        mesh=bpy.data.meshes.new(f'{identifier}-component-{i+1}')
        vertices=[(x,-z,y) for x,y,z in component['vertices']]
        mesh.from_pydata(vertices,[],[ids for _,ids in component['faces']])
        for mat in materials:
            mesh.materials.append(mat)
        for polygon, (layer,_) in zip(mesh.polygons,component['faces']):
            polygon.material_index=layer
        if mesh.validate(verbose=False):
            raise ValueError(f'{identifier} invalid source mesh {i+1}')
        bm=bmesh.new()
        bm.from_mesh(mesh)
        bad_edges=sum(not edge.is_manifold for edge in bm.edges)
        if bad_edges:
            raise ValueError(f'{identifier} component {i+1} has {bad_edges} nonmanifold edges')
        bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
        volumes=bm.calc_volume(signed=True)
        if volumes <= .01:
            raise ValueError(f'{identifier} component {i+1} has invalid volume {volumes}')
        bm.to_mesh(mesh)
        bm.free()
        mesh.update()
        mesh.calc_loop_triangles()
        checks.append(dict(vertices=len(mesh.vertices),triangles=len(mesh.loop_triangles),volumeM3=round(volumes,4),
                           nonmanifoldEdges=bad_edges))
        for triangle in mesh.loop_triangles:
            target=parts[str(triangle.material_index)]
            for vertex in triangle.vertices:
                x,z,y=mesh.vertices[vertex].co
                target.extend((round(x,6),round(y,6),round(-z,6)))
        bpy.data.meshes.remove(mesh)
    return dict(parts={i:p for i,p in parts.items() if p},checks=checks)


inputs, output, metrics=sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
materials=[bpy.data.materials.new(label) for label in ('Wall','Glazing','Roof')]
fitted=json.loads(Path(inputs).read_text())
records={identifier:export(identifier,item['parts'],materials) for identifier,item in fitted.items()}
Path(output).write_text(json.dumps({identifier:item['parts'] for identifier,item in records.items()},
                                  separators=(',',':'),allow_nan=False)+'\n')
Path(metrics).write_text(json.dumps({identifier:item['checks'] for identifier,item in records.items()},
                                   indent=2,allow_nan=False)+'\n')
print('Verified and exported six Blender envelopes')

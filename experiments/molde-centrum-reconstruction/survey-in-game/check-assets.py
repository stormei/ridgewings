"""Check GLB faces, georeferencing and unchanged Storgata roof triangles."""
import json
from pathlib import Path
import struct

import numpy as np
from PIL import Image

project = Path(__file__).resolve().parent
assets = project/'assets'

def primitives(path):
    file=path.read_bytes()
    if file[:8]!=b'glTF\x02\x00\x00\x00':
        raise ValueError(f'Expected glTF 2 binary: {path}')
    head_size=struct.unpack_from('<I',file,12)[0]
    obj=json.loads(file[20:20+head_size])
    payload=memoryview(file)[28+head_size:]
    def read(index):
        item=obj['accessors'][index]
        view=obj['bufferViews'][item['bufferView']]
        kind={5123:'<u2',5125:'<u4',5126:'<f4'}[item['componentType']]
        size={'SCALAR':1,'VEC3':3}[item['type']]
        if 'byteStride' in view:
            raise ValueError(f'Unexpected interleaved accessor: {path}')
        return np.frombuffer(payload,dtype=kind,count=item['count']*size,
                             offset=view.get('byteOffset',0)+item.get('byteOffset',0))
    for mesh in obj['meshes']:
        for part in mesh['primitives']:
            pos=read(part['attributes']['POSITION']).reshape((-1,3))
            tris=pos[read(part['indices']).reshape((-1,3))]
            material=obj['materials'][part['material']]['name']
            yield material,tris

def canonical(triangles):
    return sorted(tuple(sorted(map(tuple, triangle))) for triangle in
                  np.rint(np.concatenate(triangles)*10000).astype(np.int64))

def audit(path):
    geometry=list(primitives(path))
    triangles=np.concatenate([values for _,values in geometry])
    cross=np.cross(triangles[:,1]-triangles[:,0],triangles[:,2]-triangles[:,0])
    if not np.isfinite(triangles).all() or np.any(np.linalg.norm(cross,axis=1)<1e-8):
        raise ValueError(f'Invalid triangles in {path.name}')
    return {'bytes':path.stat().st_size,'triangles':len(triangles),
            'materials':len({name for name,_ in geometry})}

base=project.parent/'material-preview/assets/storgata-33-textured.glb'
new=assets/'storgata-33-frontage.glb'
roof={'Weathered copper','Standing seams'}
original=canonical([v for name,v in primitives(base) if name in roof])
updated=canonical([v for name,v in primitives(new) if name in roof])
if not original or updated!=original:
    raise ValueError('Storgata 33 roof triangles changed')

with Image.open(assets/'survey-ground.webp') as ground:
    config=json.loads((assets/'survey-ground.json').read_text())
    alpha=np.asarray(ground.getchannel('A'))
    if list(ground.size)!=config['sizePixels'] or np.count_nonzero(alpha)!=config['validTexelCount']:
        raise ValueError('Survey raster metadata mismatch')
    if np.any(alpha[0]) or np.any(alpha[-1]) or np.any(alpha[:,0]) or np.any(alpha[:,-1]):
        raise ValueError('Survey raster edges must blend out')
result={'storgataRoofTrianglesPreservedAt0p1Mm':len(original),
        'models':{path.name:audit(path) for path in (new,assets/'mace-frontage.glb')},
        'raster':config}
print(json.dumps(result,indent=2))

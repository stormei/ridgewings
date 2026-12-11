"""Intersect official project metadata footprints with the Årø engineering area."""
import json
import hashlib
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

import numpy as np
from shapely.geometry import Polygon, box, shape
from shapely.ops import unary_union

references = Path(sys.argv[1])
area = box(410395, 6957434, 412595, 6959434)
namespace = {'gml': 'http://www.opengis.net/gml/3.2'}
scope = {}
for name in ('laser-coverage', 'laser-romsdal-2026'):
    root = ET.parse(references/(name+'.gml')).getroot()
    records = []
    for member in root:
        properties = {child.tag.split('}')[-1]:child.text for child in member[0]}
        polygons = []
        for surface in member.findall('.//gml:Polygon', namespace):
            rings = [np.fromstring(r.text,sep=' ').reshape(-1,3)[:,:2]
                     for r in surface.findall('.//gml:posList', namespace)]
            if rings:
                polygons.append(Polygon(rings[0],rings[1:]).buffer(0))
        footprint = unary_union(polygons)
        fields = ('LAS_PROJECT_ID','LAS_PROJECT_NAME','DEKNINGSNUMMER','TILGANG','TYPE',
                  'PUNKTTETTHET','SISTEFLYDATO','OPPLOSNING','HOYDESYSTEM','PUBLISERT','PROSJEKTNR')
        row = {key:properties.get(key) for key in fields}
        row['areaCoveragePct'] = round(100*footprint.intersection(area).area/area.area,4)
        records.append(row)
    scope[name] = {'wfsReportedMatches':root.get('numberMatched'),'returnedRecords':records}
for name in ('ortho-aoi','ortho-names'):
    data = json.loads((references/(name+'.json')).read_text())
    records = []
    for project in data['projects']:
        footprint=shape(project['geometry'])
        metadata=project['metadata']
        fields=('dekningsnummer','owner','pixelSize','standardDeviation','photoDate',
                'publishedDate','productSpecificationLink','orthophotoType')
        records.append(dict(projectId=project['projectId'],projectName=project['projectName'],
                            areaCoveragePct=round(100*footprint.intersection(area).area/area.area,4),
                            **{key:metadata.get(key) for key in fields}))
    scope[name]=records
index = references/'laser-6648.vpc'
if index.is_file():
    items = json.loads(index.read_text())['features']
    footprints = []
    for item in items:
        west,south,_,east,north,_ = item['properties']['proj:bbox']
        tile = box(west,south,east,north)
        if tile.intersection(area).area:
            footprints.append(tile)
    coverage = unary_union(footprints)
    scope['copcIndex6648'] = {
        'sha256': hashlib.sha256(index.read_bytes()).hexdigest(),
        'tilesInIndex': len(items),
        'tileBoundsIntersectingAoi': len(footprints),
        'tileBoundingBoxCoveragePct': round(100*coverage.intersection(area).area/area.area,4),
        'rgbChannelsDeclared': all(channel in {field['name'] for field in item['properties']['pc:schemas']}
                                   for item in items for channel in ('Red','Green','Blue')),
    }
Path(sys.argv[2]).write_text(json.dumps(scope,indent=2,ensure_ascii=False)+'\n')

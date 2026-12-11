"""Measure the shared-map inventory and ground-relative downtown mesh export."""
import json
from pathlib import Path
import sys

import numpy as np
from shapely.geometry import LineString, Polygon, shape
from shapely.ops import transform, unary_union

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'aro-reconstruction-challenge'))
from measure import PROJECT, project, wall_section

def load(path):
    return json.loads(path.read_text())

def outline(row):
    return Polygon([PROJECT.transform(p['lon'], p['lat']) for p in row['geometry']])

def main():
    root = HERE.parents[1]
    export, output = map(Path, sys.argv[1:])
    aoi = transform(PROJECT.transform, shape(load(HERE/'aoi.geojson')['geometry']))
    osm = {}
    for row in load(root/'source-data/coastline/molde-wide-candidates.json'):
        if row['tags'].get('building') in (None, 'no', 'construction') or len(row['geometry'])<4:
            continue
        polygon = outline(row)
        if polygon.is_valid and aoi.covers(polygon.representative_point()):
            osm[row['id']] = polygon
    model_ids = set()
    ious, centroids, heights = [], [], []
    missing_sections = []
    geometry = dict(assets=0, triangles=0, degenerate=0, nonFinite=0)
    for row in load(export):
        x,z = np.asarray(row['p']).T
        e,n = project(x,z)
        polygon = Polygon(zip(e,n))
        if not aoi.covers(polygon.representative_point()):
            continue
        model_ids.add(row['id'])
        faces = np.asarray(row['triangles'])
        geometry['assets'] += 1
        geometry['triangles'] += len(faces)
        geometry['nonFinite'] += int(np.count_nonzero(~np.isfinite(faces).all(axis=(1,2))))
        axes = faces[:,1:3]-faces[:,:1]
        geometry['degenerate'] += int(np.count_nonzero(np.linalg.norm(np.cross(axes[:,0],axes[:,1]),axis=1)<1e-7))
        heights.append(float(faces[:,:,1].max()))
        if row['id'] not in osm:
            continue
        e,n = project(faces[:,:,0],faces[:,:,2])
        section = wall_section(np.stack([e,faces[:,:,1],n],axis=2))
        if section.is_empty:
            missing_sections.append(row['id'])
            continue
        reference = osm[row['id']]
        ious.append(section.intersection(reference).area/section.union(reference).area)
        centroids.append(section.centroid.distance(reference.centroid))

    streets = {}
    for row in load(root/'source-data/coastline/molde-roads.json'):
        name = row['tags'].get('name')
        if name not in ('Storgata', 'Fjordgata', 'Hamnegata', 'Fløtmannsgata','Elvemoloen'):
            continue
        line = LineString([PROJECT.transform(v['lon'],v['lat']) for v in row['geometry']]).intersection(aoi)
        if not line.is_empty:
            streets.setdefault(name,[]).append(line)
    classic = load(root/'public/scenery/molde/landmarks.json')['buildings']
    classic_ids = {row['id'] for row in classic if aoi.covers(outline(row).representative_point())}
    matched = set(osm) & (model_ids | classic_ids)
    report = dict(
        aoiAreaM2=round(aoi.area), osmFootprints=len(osm), matchedSceneIds=len(matched),
        missingIds=sorted(set(osm)-matched), separateLandmarkIds=sorted(classic_ids),
        geometry=geometry, unmatchedSectionIds=missing_sections,
        sharedMapFootprint=dict(n=len(ious),iouP10=float(np.percentile(ious,10)),
                               centroidP95M=float(np.percentile(centroids,95))),
        modelRoofTopMAboveAnchor=dict(min=min(heights),median=float(np.median(heights)),max=max(heights)),
        mappedCentrelineM={name:round(unary_union(lines).length,1) for name,lines in streets.items()})
    output.write_text(json.dumps(report,indent=2)+'\n')
    print(json.dumps(report,indent=2))

if __name__=='__main__':
    main()

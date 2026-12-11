"""Score the approved independent registry holdout after candidate selection."""
import argparse
from collections import Counter, defaultdict
import hashlib
import json
from pathlib import Path
import sys
from xml.etree import ElementTree as ET

import numpy as np
import shapely
from shapely.geometry import Point, Polygon, box
from shapely.strtree import STRtree

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from measure import AOI, PROJECT, project, wall_section


def read(path):
    return json.loads(path.read_text())


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def records(raw, old_blocks, changed_polygons):
    aoi = box(*AOI)
    previous = shapely.union_all([box(*region).buffer(10) for region in old_blocks])
    changed = shapely.union_all([poly.buffer(10) for poly in changed_polygons])
    eligible, counts = {}, Counter()
    by_number = {}
    for member in ET.parse(raw).getroot().findall('./{*}member'):
        feature = member.find('./{*}Bygning')
        if feature is None:
            raise ValueError('Unexpected registry feature')
        number = feature.findtext('./{*}bygningsnummer')
        status = feature.findtext('./{*}bygningsstatus')
        verified = feature.findtext('./{*}stedfestingVerifisert')
        geometry = feature.find('./{*}representasjonspunkt/{*}Point')
        if not number or geometry is None or not geometry.get('srsName','').endswith('::25832'):
            raise ValueError('Missing registry number or unexpected point CRS')
        loc = Point([float(value) for value in geometry.findtext('./{*}pos').split()])
        props = (status, verified, loc.wkb)
        counts['raw'] += 1
        if number in by_number:
            if by_number[number] != props:
                raise ValueError('Conflicting registry records for one building')
            counts['duplicate'] += 1
            continue
        by_number[number] = props
        if not aoi.contains(loc):
            counts['outsideAoi'] += 1
        elif status not in {'TB', 'FA', 'MF', 'MB'}:
            counts['status'] += 1
        elif verified not in {'true','1'}:
            counts['unverifiedPoint'] += 1
        elif previous.covers(loc):
            counts['previousReserveAndBuffer'] += 1
        elif changed.covers(loc):
            counts['knownTargetsAndBuffer'] += 1
        else:
            eligible[number] = loc
    counts['eligible'] = len(eligible)
    return eligible, dict(counts)


def sections(export):
    result = {}
    for asset in read(export):
        faces = np.asarray(asset['triangles'], dtype=float)
        if faces.size == 0:
            continue
        if not np.isfinite(faces).all():
            raise ValueError('Non-finite geometry in frozen export')
        # Slice in the measured metric CRS, exactly as the existing footprint check.
        east, north = project(faces[:,:,0], faces[:,:,2])
        section = wall_section(np.stack((east, faces[:,:,1], north), axis=2))
        if not section.is_empty:
            if asset['id'] in result:
                raise ValueError('Duplicate rendered building ID')
            result[asset['id']] = section
    return result


def match(points, models):
    tree = STRtree(list(models.values()))
    claims = defaultdict(list)
    ambiguous, unmatched = set(), set()
    for number, point in points.items():
        exact = tree.query(point, predicate='covered_by')
        possibilities = exact if len(exact) else tree.query(point, predicate='dwithin', distance=1)
        if len(possibilities) == 1:
            claims[int(possibilities[0])].append(number)
        elif len(possibilities) == 0:
            unmatched.add(number)
        else:
            ambiguous.add(number)
    matched = set()
    for numbers in claims.values():
        if len(numbers) == 1:
            matched.add(numbers[0])
        else:
            ambiguous.update(numbers)
    return matched, {'matched':len(matched), 'ambiguous':len(ambiguous), 'unmatched':len(unmatched)}


def main():
    parser = argparse.ArgumentParser()
    for name in ('selection', 'baseline', 'candidate', 'output'):
        parser.add_argument(name, type=Path)
    args = parser.parse_args()
    folder = Path(__file__).resolve().parent
    experiment, repo = folder.parent, folder.parents[2]
    frozen = read(args.selection)
    if (frozen['status'] != 'passed-fit' or sha(args.candidate) != frozen['candidateGeometrySha256']
        or sha(args.baseline) != frozen['baselineGeometrySha256'] or sha(Path(__file__)) != frozen['scorerSha256']):
        raise SystemExit('Geometry must match the passing frozen fit selection.')
    manifest = read(folder/'holdout-commitment.json')
    raw = repo/manifest['rawFile']
    if sha(raw) != manifest['sha256']:
        raise SystemExit('Sealed holdout hash mismatch.')
    previous = read(repo/'reference-only/aro-baseline-reserved/cases.json')
    target_ids = {row['id'] for row in read(folder/'inventory-audit.json')['missing']}
    target_ids |= {int(i) for i in read(experiment/'phase2/evidence/candidate-02/cloud-fit.json')['rows']}
    polygons = {way['id']:Polygon([PROJECT.transform(v['lon'], v['lat']) for v in way['geometry']])
                for way in read(repo/'source-data/coastline/molde-wide-candidates.json') if way['id'] in target_ids}
    if set(polygons) != target_ids:
        raise SystemExit('Explicit fit exclusion geometry is incomplete.')
    points, counts = records(raw, previous['blocks'], polygons.values())
    before_ids, baseline = match(points, sections(args.baseline))
    after_ids, candidate = match(points, sections(args.candidate))
    n = len(points)
    baseline['coverage'] = baseline['matched']/n if n else None
    candidate['coverage'] = candidate['matched']/n if n else None
    candidate_only = len(after_ids-before_ids)
    baseline_only = len(before_ids-after_ids)
    result = {'counts':counts, 'baseline':baseline, 'candidate':candidate,
              'candidateOnly':candidate_only, 'baselineOnly':baseline_only,
              'thresholds':{'eligibleAtLeast':30,'pointCoverageAtLeast':.99,'newlyMissingAtMost':0},
              'passed':n>=30 and candidate['coverage']>=.99 and baseline_only==0,
              'holdoutSha256':manifest['sha256']}
    args.output.write_text(json.dumps(result,indent=2)+'\n')
    print(json.dumps(result,indent=2))
    return 0 if result['passed'] else 1


if __name__ == '__main__':
    raise SystemExit(main())

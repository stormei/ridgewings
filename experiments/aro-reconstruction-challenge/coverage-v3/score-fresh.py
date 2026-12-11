"""Score the committed 191-point cohort once from fit-frozen geometry."""
import hashlib
import importlib.util
import json
from pathlib import Path
import sys

from shapely.geometry import Point

HERE = Path(__file__).resolve().parent
PREVIOUS = HERE.parent/'coverage-v2'/'score-holdout.py'
spec = importlib.util.spec_from_file_location('match_rules', PREVIOUS)
rules = importlib.util.module_from_spec(spec)
spec.loader.exec_module(rules)


def main():
    selection, gates, prior, candidate, output = map(Path, sys.argv[1:])
    if output.exists():
        raise SystemExit('The fresh cohort has already been scored.')
    frozen = rules.read(selection)
    if (frozen['status'] != 'passed-fit' or
        any(rules.sha(file) != frozen[key] for key, file in {
            'fitGatesSha256': gates, 'baselineGeometrySha256': prior,
            'candidateGeometrySha256': candidate, 'scorerSha256': Path(__file__),
            'matchRulesSha256': PREVIOUS}.items())):
        raise SystemExit('Inputs do not match the passing frozen selection.')
    checks = rules.read(gates)
    names = {row['name'] for row in checks}
    if (not {f'Render performance C0{i}' for i in range(1,9)} <= names or
        'Reserved V04 runway clear' not in names or not all(row['passed'] for row in checks)):
        raise SystemExit('Fit gates did not qualify.')
    baseline, proposed = rules.sections(prior), rules.sections(candidate)
    manifest = rules.read(HERE/'fresh-holdout-commitment.json')
    private = HERE.parents[2]/'reference-only'/'aro-coverage-v3'/'fresh-spatial-holdout.json'
    data = private.read_bytes()
    digest = hashlib.sha256(data).hexdigest()
    if digest != frozen['holdoutSha256'] or digest != manifest['freshCohortSha256']:
        raise SystemExit('Fresh cohort commitment does not match.')
    points = {r['id']:Point(*r['xy']) for r in json.loads(data)}
    if len(points) != 191 or len(points) != manifest['cohortCount'] or manifest['overlapWithPreviouslyScored'] != 0:
        raise SystemExit('Unexpected cohort size or overlap.')
    before_ids, before = rules.match(points, baseline)
    after_ids, after = rules.match(points, proposed)
    for row in [before, after]:
        row['coverage'] = row['matched']/len(points)
    lost = len(before_ids-after_ids)
    result = dict(cohortCount=len(points), holdoutSha256=digest, baseline=before, candidate=after,
                  newlyMatched=len(after_ids-before_ids), newlyMissing=lost,
                  threshold=dict(matchedAtLeast=190, coverageAtLeast=.99, newlyMissingAtMost=0),
                  passed=after['matched']>=190 and lost==0)
    with output.open('x') as file:
        json.dump(result,file,indent=2)
        file.write('\n')
    print(json.dumps(result,indent=2))
    return 0 if result['passed'] else 1


if __name__ == '__main__':
    raise SystemExit(main())

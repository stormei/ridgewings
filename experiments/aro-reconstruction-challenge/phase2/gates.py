"""Apply the approved fit or reserved checks to measured baseline/candidate data."""
import argparse
import json
from pathlib import Path


def comparison(before,after):
    return dict(baseline=before,candidate=after)


def evaluate(baseline, candidate, baseline_perf, candidate_perf, base_cloud=None, cloud=None):
    gates=[]

    def gate(name, value, passed, detail=''):
        gates.append(dict(name=name,value=value,passed=bool(passed),detail=detail))

    pre,post=baseline['footprint'],candidate['footprint']
    gate('Footprint and placement',comparison([pre['iouP10'],pre['centroidM']['p95Abs']],
                                               [post['iouP10'],post['centroidM']['p95Abs']]),
          post['n']>=30 and post['iouP10']>=.98 and post['centroidM']['p95Abs']<=.5)
    inventory=candidate['completeness']
    ratio=inventory['matched']/inventory['mappedWays']
    gate('Eligible inventory',ratio,ratio>=.99 and not set(inventory['missingIds'])-set(baseline['completeness']['missingIds']))
    valid=candidate['geometry']
    gate('Mesh finite and nondegenerate',valid,valid['degenerate']==valid['nonFinite']==0)
    b,c=baseline['terrain']['rendered'],candidate['terrain']['rendered']
    gate('Unchanged terrain p95',comparison(b,c),c['n']>=(100 if cloud else 50) and c['p95Abs']<=b['p95Abs']+.10)
    if cloud:
        pre,post=base_cloud['rows'],cloud['rows']
        errors={i:comparison(pre[i]['p90ResidualM'],r['p90ResidualM']) for i,r in post.items()}
        good=all(abs(r['p90ResidualM'])<=1.25 and abs(r['p90ResidualM'])<=abs(pre[i]['p90ResidualM'])+.30
                 and r['coverage']>=.70 and r['paired']>=6 for i,r in post.items())
        gate('Priority roof height p90',errors,good and cloud['medianAbsP90M']<=.7*base_cloud['medianAbsP90M'])
        gate('Centred roof profile residual',comparison(base_cloud['medianProfileRmseM'],cloud['medianProfileRmseM']),
              cloud['medianProfileRmseM']<=.55)
        gap={i:comparison(max(w['maxGapM'] for w in pre[i]['contact'].values()),
                          max(w['maxGapM'] for w in r['contact'].values())) for i,r in post.items()}
        gate('Perimeter terrain-contact gap',gap,max(r['candidate'] for r in gap.values())<=.25)
        old={b['id']:b for b in baseline['buildingRows'] if str(b['id']) not in post}
    else:
        old={b['id']:b for b in baseline['buildingRows']}
        value=candidate['roof']['centeredProfileRmseM']
        gate('Reserved roof profile',value,value['n']>=30 and value['p95Abs']<=1.70)
    unchanged=[old[b['id']]['iou']-b['iou'] for b in candidate['buildingRows']
               if 'iou' in b and b['id'] in old and 'iou' in old[b['id']]]
    gate('Unchanged footprint IoU loss',max(unchanged,default=0),max(unchanged,default=0)<=.01)
    base_views={v['id']:v for v in baseline_perf['results']}
    for view in candidate_perf['results']:
        identifier=view['id']
        old=base_views[identifier]
        a,b=old['medians'],view['medians']
        stalls=all(w['stalledFrames']<=y['stalledFrames']+1 for w,y in zip(view['windows'],old['windows']))
        valid=a['drawsP95'] is not None and b['drawsP95'] is not None
        passed=(valid and b['gapP95Ms']<=min(18.5,a['gapP95Ms']*1.1) and b['gapP99Ms']<=25 and
                b['cpuP95Ms']<=min(12,a['cpuP95Ms']*1.15) and b['drawsP95']<=a['drawsP95']*1.1 and
                b['trianglesP95']<=a['trianglesP95']*1.1 and stalls)
        gate('Render performance '+identifier,comparison(a,b),passed)
    return gates


def main():
    parser=argparse.ArgumentParser()
    for name in ('baseline','candidate','baseline_perf','candidate_perf','output'):
        parser.add_argument(name,type=Path)
    parser.add_argument('--cloud',nargs=2,type=Path)
    args=parser.parse_args()
    read=lambda path:json.loads(path.read_text())
    results=evaluate(*map(read,(args.baseline,args.candidate,args.baseline_perf,args.candidate_perf)),
                     *([read(x) for x in args.cloud] if args.cloud else []))
    args.output.write_text(json.dumps(results,indent=2,allow_nan=False)+'\n')
    for result in results:
        print(('PASS' if result['passed'] else 'FAIL'),result['name'])
    return 0 if all(r['passed'] for r in results) else 1


if __name__=='__main__':
    raise SystemExit(main())

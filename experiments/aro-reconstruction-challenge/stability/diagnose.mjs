import fs from 'node:fs';

const [output, ...inputs] = process.argv.slice(2);
if (!output || !inputs.length) throw Error('Specify output followed by label=raw_capture.json');
const focus = new Set(['C01', 'C04', 'C08']);
const quantile = (values, q) => {
  if (!values.length) return null;
  const ordered = values.slice().sort((a, b) => a-b);
  const index = (ordered.length-1)*q;
  return Number((ordered[Math.floor(index)] +
    (ordered[Math.ceil(index)]-ordered[Math.floor(index)])*(index%1)).toFixed(3));
};
const select = ({frames, diagnostics, status, valid}) => {
  const priorCpu = {onTime:[], missedRefresh:[]};
  for (let index=1; index<frames.length; index++) {
    const [elapsed] = frames[index];
    priorCpu[elapsed>25?'missedRefresh':'onTime'].push(frames[index-1][1]);
  }
  return {
    valid,
    frames:frames.length,
    missedRefresh:priorCpu.missedRefresh.length,
    stalls:frames.filter(([elapsed]) => elapsed>50).length,
    p95GapMs:quantile(frames.map(frame => frame[0]), .95),
    p95CpuMs:quantile(frames.map(frame => frame[1]), .95),
    p95Draws:quantile(frames.map(frame => frame[2]), .95),
    p95Triangles:quantile(frames.map(frame => frame[3]), .95),
    priorCpuMedianMs:Object.fromEntries(Object.entries(priorCpu).map(([key, values]) => [key,quantile(values,.5)])),
    lods:status.lods,
    gpuMs:diagnostics ? {
      supported:diagnostics.gpuTimer,
      samples:diagnostics.gpu.length,
      median:quantile(diagnostics.gpu,.5),
      p95:quantile(diagnostics.gpu,.95)
    } : undefined,
    phasesP95:diagnostics ? [0,1,2,3,4].map(i=>quantile(diagnostics.phases.map(row=>row[i]),.95)) : undefined,
    focus:diagnostics?.focus,
    visibility:diagnostics?.visibility
  };
};
const results = Object.fromEntries(inputs.map(input => {
  const equals = input.indexOf('=');
  if (equals<1) throw Error('Missing capture label: '+input);
  const data = JSON.parse(fs.readFileSync(input.slice(equals+1), 'utf8'));
  return [input.slice(0,equals), {
    route:data.route,
    browser:data.browser.browserVersion,
    views:data.views.filter(view=>focus.has(view.id)).map(({id,runs})=>({id,windows:runs.map(select)}))
  }];
}));
fs.writeFileSync(output, JSON.stringify(results,null,2)+'\n');

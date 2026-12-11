import fs from 'node:fs';

const [output,...paths]=process.argv.slice(2);
const runs=paths.map(path=>JSON.parse(fs.readFileSync(path,'utf8')));
const [first]=runs;
const views=runs.flatMap(run=>run.views);
const errors=run=>run.events.filter(e=>
  e.method==='Runtime.exceptionThrown'||
  /gl_invalid|shader error|texture format and sampler|context lost/i.test(e.text??e.arguments?.join(' ')??''));
const status=views[0]?.runs[0]?.status;
const expected=Array.from({length:8},(_,i)=>'C0'+(i+1));
const hasFullFrame=run=>run.status.width===1280&&run.status.height===720&&
  run.status.scale===1&&run.status.gpu===status?.gpu&&
  run.frames.every(([, , calls, triangles])=>calls>1&&triangles>2);
if(views.length!==8 || new Set(views.map(v=>v.id)).size!==8 ||
    views.some((view,i)=>view.id!==expected[i]||view.preSampleErrors.length||view.runs.length!==3||
      view.runs.some(run=>!run.valid||!hasFullFrame(run))) ||
    runs.some(run=>run.route!==first.route||run.browser.browserVersion!==first.browser.browserVersion||
      run.warmupMs!==5000||run.sampleWindowMs!==12000||errors(run).length)){
  throw Error('The expected eight-view clean capture is incomplete');
}
fs.writeFileSync(output,JSON.stringify({...first,views,events:runs.flatMap(run=>run.events),
  sessionViews:runs.map(run=>run.views.map(v=>v.id))},null,2)+'\n');

import fs from 'node:fs/promises';
import path from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';

const [cameraPath, output, route = 'http://127.0.0.1:4196/?location=molde&aircraft=as33&aroBaseline=1'] = process.argv.slice(2);
if (!cameraPath || !output) throw Error('Specify camera manifest and capture output directory');
const config = JSON.parse(await fs.readFile(cameraPath, 'utf8'));
const repeats = Number(process.env.ARO_REPEATS ?? 3);
const warmupMs = Number(process.env.ARO_WARMUP_MS ?? 1000);
const sampleWindowMs = Number(process.env.ARO_SAMPLE_MS ?? 4000);
const contactPoints = process.env.ARO_CONTACT_POINTS
  ? JSON.parse(await fs.readFile(process.env.ARO_CONTACT_POINTS,'utf8'))
  : null;
if (!Number.isInteger(repeats) || repeats < 1 || repeats > 5) throw Error('Expected 1–5 repeats');
await fs.mkdir(output, {recursive:true});
const browser = 'http://127.0.0.1:9334';
const response = await fetch(browser+'/json/new?about:blank', {method:'PUT'});
if (!response.ok) throw Error('Chrome debugger returned '+response.status);
const target = await response.json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve,reject) => {ws.onopen=resolve;ws.onerror=reject;});
let id = 0;
const pending = new Map(), events = [], requests = new Map();
ws.onmessage = ({data}) => {
  const message = JSON.parse(data);
  if (message.id) {
    const call = pending.get(message.id);
    if (!call) return;
    pending.delete(message.id);
    clearTimeout(call.timer);
    if (message.error) call.reject(Error(JSON.stringify(message.error)));
    else call.resolve(message.result);
  } else if (message.method === 'Network.requestWillBeSent') {
    requests.set(message.params.requestId,message.params.request.url.split('?')[0]);
  } else if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
    events.push({method:message.method, arguments:message.params.args.map(arg=>arg.value ?? arg.description)});
  } else if (message.method === 'Log.entryAdded' && ['error','warning'].includes(message.params.entry.level)) {
    const {source,level,text}=message.params.entry;
    if(events.length<500) events.push({method:message.method,source,level,text});
  } else if (message.method === 'Network.loadingFailed' || message.method === 'Runtime.exceptionThrown'
      || (message.method === 'Network.responseReceived' && message.params.response.status >= 400)) {
    const {requestId, errorText, response, exceptionDetails} = message.params;
    events.push({method:message.method, url:requests.get(requestId), errorText, status:response?.status,
      exception:exceptionDetails?.exception?.description});
  }
};
function send(method,params={}) {
  return new Promise((resolve,reject) => {
    const callId = ++id;
    const timer = setTimeout(() => {pending.delete(callId);reject(Error('CDP deadline '+method));},60000);
    pending.set(callId,{resolve,reject,timer});
    ws.send(JSON.stringify({id:callId,method,params}));
  });
}
async function evaluate(expression) {
  const result = await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
  if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || expression);
  return result.result.value;
}
async function until(expression, seconds) {
  const deadline=Date.now()+seconds*1000;
  do {
    const result=await evaluate(expression);
    if(result) return result;
    await wait(700);
  } while(Date.now()<deadline);
  throw Error('Readiness timeout '+expression+' '+JSON.stringify(await evaluate('window.aroBaseline?.status()')));
}
const {Browser:browserVersion,'User-Agent':userAgent} = await (await fetch(browser+'/json/version')).json();
const profile=new URL(route).searchParams.has('aroProfile');
const result={route, browser:{browserVersion,userAgent}, columns:['frameGapMs','cpuSubmissionMs','observedDrawEvents','observedSubmittedTriangles'],sampleWindowMs,warmupMs,repeats,views:[],events};
if(profile) result.diagnosticColumns=['cameraAndSchedulingMs','sceneryUpdateMs','environmentUpdateMs','renderSubmissionMs','frameGapMs'];
try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Log.enable');
  await send('Network.setBlockedURLs',{urls:['*arcgisonline.com*','*googleapis.com*','*google.com/maps*','*gstatic.com*']});
  await send('Emulation.setDeviceMetricsOverride',{width:config.viewport[0],height:config.viewport[1],deviceScaleFactor:1,mobile:false});
  await send('Page.bringToFront');
  await send('Page.navigate',{url:route});
  await until('Boolean(window.aroBaseline)',110);
  for (const view of config.views) {
    await evaluate('window.aroBaseline.setView('+JSON.stringify(view)+')');
    await until('(()=>{const s=window.aroBaseline.status();return s.ready && s.lods && s.settled>=8 && s.ground!==null})()',155);
    await wait(warmupMs);
    const preSampleErrors=await evaluate('window.aroBaseline.errors?.() ?? []');
    const shot=await send('Page.captureScreenshot',{format:'png',fromSurface:true});
    await fs.writeFile(path.join(output,view.id+'.png'),Buffer.from(shot.data,'base64'));
    const runs=[];
    for(let i=0;i<repeats;i++){
      await evaluate('window.aroBaseline.startSample()');
      await wait(sampleWindowMs);
      const status=await evaluate('window.aroBaseline.status()');
      const frames=await evaluate('window.aroBaseline.frames()');
      const glErrors=await evaluate('window.aroBaseline.errors?.() ?? []');
      const diagnostics=profile?await evaluate('window.aroBaseline.diagnostics()'):undefined;
      runs.push({status,frames,glErrors,diagnostics,
        valid:status.ready && !status.busy && status.settled>=8 && frames.length>=15 &&
          preSampleErrors.length===0 && glErrors.length===0});
    }
    const contacts=contactPoints?await evaluate('window.aroBaseline.sampleTerrain('+JSON.stringify(contactPoints)+')'):undefined;
    result.views.push({id:view.id,preSampleErrors,runs,contacts});
    console.log(view.id,runs.map(run=>run.frames.length),runs[0].status.gpu);
    await fs.writeFile(path.join(output,'browser-baseline.json'),JSON.stringify(result,null,2)+'\n');
    if (view.id==='C01') {
      const points=[];
      for(let z=-928;z<950;z+=48) for(let x=-1056;x<1070;x+=48) points.push([x,z]);
      const samples=await evaluate('window.aroBaseline.sampleTerrain('+JSON.stringify(points)+')');
      const rawTerrain=process.env.ARO_RAW_TERRAIN ?? path.join(output,'terrain-samples.json');
      await fs.writeFile(rawTerrain,JSON.stringify(samples)+'\n');
    }
  }
} finally {
  if (new URL(route).searchParams.has('aroTrace')) result.trace=await evaluate('window.aroBaseline?.trace()').catch(()=>[]);
  await fs.writeFile(path.join(output,'browser-baseline.json'),JSON.stringify(result,null,2)+'\n');
  ws.close();
  await fetch(browser+'/json/close/'+target.id).catch(()=>{});
}

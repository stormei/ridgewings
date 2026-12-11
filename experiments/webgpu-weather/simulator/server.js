import {readFile,mkdir,writeFile,access,copyFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {ignImageryServer} from '../../../src/server/ign-imagery-server.js';
import {validWasserkuppeTile} from '../../../src/server/wasserkuppe-imagery-server.js';
import {waterPresetServer} from '../../../src/server/water-preset-server.js';
import {sceneryAuthServer} from '../../../src/server/scenery-auth-server.js';
import {flightBenchmarkServer} from '../../../src/server/flight-benchmark-server.js';
const root=fileURLToPath(new URL('../../../',import.meta.url)),lab=fileURLToPath(new URL('../',import.meta.url)),cache=path.join(lab,'.cache');

// Share existing imagery read-only. Cache newly requested tiles and preset
// edits inside the experiment so the production simulator stays untouched.
export function simulatorServerPlugins(){
 const ign=ignImageryServer();const configureIgn=ign.configResolved;ign.configResolved=config=>configureIgn({...config,root:cache});
 let worker,starting,sequence=0;const requests=new Map(),pending=new Map();
 async function download(z,x,y){
  if(!worker){starting??=(async()=>{
   await mkdir(cache,{recursive:true});const original=await readFile(path.join(root,'scripts/wasserkuppe-imagery.py'),'utf8');
   const script=path.join(cache,'wasserkuppe-worker.py');
   await writeFile(script,original.replace('ROOT=Path(__file__).resolve().parents[1]',`ROOT=Path(${JSON.stringify(root)})\nCACHE_ROOT=Path(${JSON.stringify(cache)})`).replaceAll("ROOT/f'public/scenery/wasserkuppe/imagery/","CACHE_ROOT/f'public/scenery/wasserkuppe/imagery/"));
   worker=spawn(process.env.FLIGHTSIM_TERRAIN_PYTHON||path.join(root,'.venv-terrain/bin/python'),[script,'serve'],{stdio:['pipe','pipe','pipe']});
   createInterface({input:worker.stdout}).on('line',line=>{try{const result=JSON.parse(line),task=requests.get(result.id);if(task){requests.delete(result.id);result.error?task.reject(Error(result.error)):task.resolve(result.path);}}catch{}});
   worker.stderr.on('data',data=>console.warn(String(data).trim()));
   const fail=error=>{worker=null;for(const task of requests.values())task.reject(error);requests.clear();};worker.on('error',fail);worker.stdin.on('error',fail);worker.on('exit',()=>fail(Error('German imagery worker stopped')));
  })().finally(()=>{starting=null;});await starting;}
  return new Promise((resolve,reject)=>{const id=++sequence;requests.set(id,{resolve,reject});worker.stdin.write(JSON.stringify({id,tile:[z,x,y]})+'\n');});
 }
 const scenery={name:'simulator-isolated-scenery-services',configureServer(server){
  server.httpServer?.once('close',()=>worker?.kill());
  server.middlewares.use(async(req,res,next)=>{
   const match=/^\/api\/(ign|wasserkuppe)-imagery\/(\d+)\/(\d+)\/(\d+)\.(jpg|png)$/.exec((req.url||'').split('?')[0]);if(!match)return next();
   if(!['GET','HEAD'].includes(req.method)){res.statusCode=405;return res.end();}
   const [,provider,zs,xs,ys,ext]=match,z=+zs,x=+xs,y=+ys,region=provider==='ign'?'aubenasson':'wasserkuppe',relative=`public/scenery/${region}/imagery/${z}/${x}/${y}.${ext}`;
   if(provider==='wasserkuppe'&&!validWasserkuppeTile(z,x,y)){res.statusCode=400;return res.end('Outside scenery area');}
   try{const data=await readFile(path.join(root,relative));res.setHeader('Content-Type',provider==='ign'?'image/jpeg':'image/png');res.setHeader('Cache-Control','public, max-age=86400');return res.end(req.method==='HEAD'?undefined:data);}catch{}
   if(provider==='ign')return next();
   try{const key=`${z}/${x}/${y}`;let file=path.join(cache,relative);try{await access(file);}catch{if(!pending.has(key))pending.set(key,download(z,x,y).finally(()=>pending.delete(key)));file=await pending.get(key);}const data=await readFile(file);res.setHeader('Content-Type','image/png');res.setHeader('Cache-Control','public, max-age=86400');res.end(req.method==='HEAD'?undefined:data);}catch(error){console.warn('Experimental German imagery',error.message);res.statusCode=502;res.end('Imagery temporarily unavailable');}
  });
 }};
 const presetFile=path.join(cache,'water-presets.json');
 const presets={name:'simulator-isolated-preset-initialization',async configureServer(){await mkdir(cache,{recursive:true});try{await access(presetFile);}catch{try{await copyFile(path.join(root,'public/water-presets.json'),presetFile);}catch{}}}};
 return [scenery,ign,presets,sceneryAuthServer(),waterPresetServer({file:presetFile}),flightBenchmarkServer()];
}

// Generate a disposable preview from the archived AS 33 Me C3 development copy.
// No writes to C3, its validation files or the stable simulator.
import {cpSync,existsSync,readFileSync,writeFileSync,mkdirSync,symlinkSync,lstatSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const here=dirname(fileURLToPath(import.meta.url)),root=resolve(here,'../..');
const source=resolve(root,'tmp/lx-run'),site=resolve(root,'tmp/lx-maps/site');
const read=p=>readFileSync(p,'utf8');
for(const line of read(source+'/c3/manifest.sha').trim().split('\n')){
 const [hash,name]=line.split('  ');
 if(createHash('sha256').update(readFileSync(source+'/'+name)).digest('hex')!==hash)throw Error('C3 changed: '+name);
}
function folder(p){
 if(existsSync(p)&&lstatSync(p).isSymbolicLink())throw Error('Symlink in staging path');
 mkdirSync(p,{recursive:true});
}
folder(site);folder(site+'/ridgewings');
for(const name of ['node_modules','assets','water','public','instruments','river-data','scenery-place-data']){
 if(!existsSync(site+'/'+name))symlinkSync(root+'/'+name,site+'/'+name,'dir');
}
for(const name of ['src','aircraft','behind-the-scenes.html','flight-analysis.html','index.html','package.json','ATTRIBUTION.md','vite.config.js']){
 const from=source+'/'+name,to=site+'/'+name;
 if(existsSync(to)&&lstatSync(to).isSymbolicLink())throw Error('Linked output');
 cpSync(from,to,{recursive:true,filter:p=>!p.endsWith('.blend')});
}
for(const name of ['index.html','main.mjs','racing.mjs','task-screen.mjs','region.mjs','sectors.mjs','soaring.mjs','route.mjs','operations.mjs','encoder-pick.mjs','climb-view.mjs','providers.mjs','me-polar.mjs','es-polar.mjs','final-glide.mjs','navigation.mjs','chart.mjs','terrain-sheet.mjs','relief.mjs'])cpSync(here+'/'+name,site+'/ridgewings/'+name);
cpSync(root+'/tmp/lx-soar/recordings.json',site+'/ridgewings/recordings.json');
function edit(name,fn){const p=site+'/'+name;writeFileSync(p,fn(read(p)))}
function sub(source,a,b){if(!source.includes(a))throw Error('Missing anchor '+a);return source.replace(a,b)}
edit('vite.config.js',s=>sub(sub(s,"input:{game:","input:{ridgewings:'ridgewings/index.html',game:"),"fs:{allow:['../..']}","fs:{allow:['../../..'],deny:['**/reference-only/**','**/.git/**','**/.env*','**/*.hgl*','**/*.blend','**/*.pem','**/*.key']}"));
edit('index.html',s=>s.replace(/Flightline/gi,'RidgeWings'));
edit('aircraft/as33-me/view.html',s=>sub(s.replaceAll('AS 33 Me · Full glider inspection','RidgeWings · AS 33 Me'),'...inspectionNavigation,east:3,north:4,fix:3,satellites:6,airborne:true,airports:[{name:"DEMO FIELD",x:0,z:0,id:"D1"},{name:"DEMO STRIP",x:-1700,z:1800,id:"D2"}]','...inspectionNavigation,...(parent.ridgeMaps?.fixture??{east:3,north:4,fix:3,satellites:6,airports:[{name:"DEMO FIELD",x:0,z:0,id:"D1"},{name:"DEMO STRIP",x:-1700,z:1800,id:"D2"}]}),airborne:true'));
edit('aircraft/as33/avionics.js',s=>sub(s,'[map.snapshot(),map.edit','[parent.ridgeMaps?.version,map.soaring?.active,map.configEdit,map.byDistance,map.snapshot(),map.edit'));
edit('src/flight/instruments/lx/surface.js',s=>{
 s=sub(s," if(!s.bus||s.stage==='off')return;"," if(!s.bus||s.stage!=='run')parent.ridgeMaps?.clear(); if(!s.bus||s.stage==='off')return;");
 s=sub(s,' const target=s.target,pt=', ' if(!parent.ridgeMaps?.draw(c,s)){\n const target=s.target,pt=');
 s=sub(s,"[s.list.length?'SELECT':'','MC',s.mode<2?'ORIENT':'','OFF']","[s.mode===6?'GOTO':s.mode===4||s.list.length?'SELECT':'','MC',s.mode===6?'SORT':s.mode<2?'ORIENT':'','OFF']");
 s=sub(s,' if(s.toast){',' }\n if(s.toast){');
 return sub(s,"text(mode+'    /    '+(target?.name","text(mode+'    /    '+(s.target?.name");
});
edit('src/app/game.js',s=>{
 const netto=s.match(/nettoMps:get\('gear\/wow'\).*?(?=,taskPoints:)/)?.[0];
 if(!netto)throw Error('Missing simulator netto input');
 return sub(s,'origin:AIRPORT,fix:3',netto+',hostTask:true,hostIndex:taskIndex,te:varioSpeedMps,scale:Math.sqrt(1.070/(get("atmosphere/rho-slugs_ft3")*515.379)),origin:AIRPORT,fix:3');
});
edit('src/flight/instruments/lx/computer.js',s=>{
 s=sub(s,'this.northUp=!this.northUp;','this.goalUp=false;this.northUp=!this.northUp;');
 s=sub(s,'this.history.push({x:', 'this.history.push({airborne:f.airborne,altitudeM:f.altitudeM,x:');
 s=sub(s,'this.range=Math.max(1','this.range=globalThis.parent?.ridgeMaps?.manualRange(this)??this.range;this.range=Math.max(1');
 s=sub(s,'this.page=1-this.page','this.page=this.mode?1-this.page:(this.page+d+3)%3');
 return sub(s,'this.page=1-this.page','this.page=this.mode?1-this.page:(this.page+1)%3');
});
edit('src/flight/instruments/lx/prototype.js',s=>"import {operational} from '../../../../ridgewings/operations.mjs';\n"+sub(s,'extends Computer','extends operational(Computer)'));
edit('aircraft/as33/lx9070-controls.js',s=>{
 s=sub(s,' const dispose=bindLXInteraction',' const releasePick=navigation.experimental?bindEncoderPick(model,bindings):null;\n const dispose=bindLXInteraction');
 return "import {bindEncoderPick} from '../../ridgewings/encoder-pick.mjs';\n"+sub(s,'dispose();motion.dispose();','dispose();releasePick?.();motion.dispose();');
});
edit('src/flight/instruments/cockpit-interaction.js',s=>sub(s,
 'const wheel=e=>{if(e.deltaY===0)return;',
 'const wheel=e=>{const delta=e.deltaY||(e.shiftKey?e.deltaX:0);if(!delta)return;').replace('(e.deltaY<0?','(delta<0?'));
console.log('Staged RidgeWings map lab in '+site);

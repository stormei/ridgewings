import records from './recordings.json';
import {LXNavigation} from '/src/flight/instruments/lx/prototype.js';
import {Racing as Course,taskGlide} from './racing.mjs';
import {warningFor} from './region.mjs';
import {parseCup,exampleCup} from './route.mjs';
import {overlay,airspace,FlightStats} from './operations.mjs';
import {Soaring,turnFixture,describeWind,windComponents} from './soaring.mjs';
import {esPolar} from './es-polar.mjs';
import {mePolar} from './me-polar.mjs';
import {finalGlide} from './final-glide.mjs';
import {chart} from './chart.mjs';
import {field,kartverket} from './providers.mjs';

const el=id=>document.getElementById(id);
const bench=new LXNavigation(),ctx=document.querySelector('canvas').getContext('2d');
const isEs=()=>view==='bench'&&el('airframe').value==='es';
const fixture={origin:field,fix:3,satellites:6,airborne:true,east:-18,north:-10,headingDeg:241,
 speedKts:40,tasKts:42,mapGeography:{elevationM:583},airports:[field],taskPoints:[{name:'TEST TP',x:-1850,z:1250,id:'T1'}]};
function routeFrame(){
 const points=settings.route.points;
 return {points,airports:[field,...points.filter(p=>p.landable&&p.code!==field.id)]};
}
function approach(t){
 const x=(210-t)*18,z=(t-210)*10;
 const wind=Number(el('wind').value),d=Math.hypot(x,z)||1;
 return {...fixture,...routeFrame(),x,z,windEast:-x/d*wind,windNorth:z/d*wind,altitudeM:1450-t*.6,groundMsl:settings.provider.height(x,z)};
}
let playing=false,playPhase=false;
function pause(){playing=false;el('play').textContent='Play ×5'}
function reading(row){
 const [tick,x,z,altitudeM,east,north,headingDeg,te,tasKts,speedKts,bank]=row;
 return {tick,x,z,altitudeM,east,north,headingDeg,te,tasKts,speedKts,bank,fix:3,airborne:true};
}
function seek(continuous=false){
 bench.soaring=new Soaring();
 bench.stats=new FlightStats();bench.route=settings.route;
 if(!continuous)bench.course=new Course(settings.route.legs);
 const record=p=>{bench.stats.sample(p);if(!continuous||p.tick>bench.tick-120)bench.course.sample(p)};

 const t=Number(el('time').value);
 bench.history=[];
 if(el('scenario').value!=='approach'){
  const dir=el('scenario').value==='right'?1:-1;
  const replay=el('scenario').value==='flight';
  let p;
  for(let i=0;i<=Math.round(t*10);i++){
   if(replay){
    p=reading(records[isEs()?'es':'me'][i]);
   }else{
    p=turnFixture(i/10,dir,isEs()?25:28);
    p.speedKts=p.tasKts/1.07;
   }
   p.tick=bench.tick-Math.round(t*120)+i*12;
   bench.soaring.sample(p,settings.thermal);record(p);
   if(i%10===0)bench.history.push(p);
  }
  bench.sample({...fixture,...routeFrame(),...p,groundMsl:settings.provider.height(p.x,p.z)});
  el('elapsed').value=t+' s';bench.draw(ctx);return;
 }
 for(let i=0;i<=t;i++){
  const {x,z,altitudeM}=approach(i);
  const p={tick:bench.tick-(t-i)*120,x,z,altitudeM,airborne:true,fix:3};
  bench.history.push(p);record(p);
 }
 bench.sample({...approach(t),tick:bench.tick});
 el('elapsed').value=t+' s';bench.draw(ctx);
}
let active=bench,view='bench',frame;
const pages=[...document.querySelectorAll('[data-page]')];
const settings={route:parseCup(exampleCup,field),thermal:{enabled:true,angle:180,width:1,zone:false,reserve:100},version:0,labels:20,manualRange(s){
 if(!settings.auto)return s.range;
 settings.auto=el('auto').checked=false;
 return s.displayWidth??s.range;
}};
settings.declare=route=>{
 settings.route=route;settings.version++;
 if(view==='bench')seek();
 if(view==='viewer')setInspection();
};
const tape=records.me.map(reading);
let running=false;
function setInspection(){
 const index=Number(el('position').value)*10;
 const p=tape[index];
 settings.fixture=el('player').hidden?approach(90):{...fixture,...routeFrame(),...p,tick:undefined,
  replayIndex:index,iasKph:p.speedKts*1.852,varioMps:p.te,mechanicalMps:p.te,groundMsl:settings.provider.height(p.x,p.z)};
 el('clock').value=index/10+' s';
 el('session').textContent=el('player').hidden?'AS 33 Me · inspection data':'Recorded Me · uniform updraft · instrument replay';
 settings.version++;
}
settings.replay=(device,f)=>{
 if(device.replayIndex===f.replayIndex)return;
 const index=f.replayIndex;
 const dismissed=device.soaring.turn?.dismissed&&index>device.replayIndex;
 device.replayIndex=index;
 device.soaring=new Soaring();device.stats=new FlightStats();device.course=new Course(settings.route.legs);
 device.history=[];
 for(let i=0;i<=index;i++){
  const p=tape[i];
  device.soaring.sample(p,settings.thermal);device.stats.sample(p);device.course.sample(p);
  if(i%10===0)device.history.push(p);
 }
 if(dismissed)device.soaring.exit();
};
function stopInspection(){running=false;el('run').textContent='Play ×5'}
el('recorded').onclick=()=>{
 stopInspection();el('player').hidden=!el('player').hidden;
 el('recorded').textContent=el('player').hidden?'Replay JSBSim circles':'Return to inspection';
 setInspection();
};
el('position').oninput=()=>{stopInspection();setInspection()};
el('run').onclick=()=>{
 if(+el('position').value>=164)el('position').value=0;
 running=!running;el('run').textContent=running?'Pause':'Play ×5';
};
setInterval(()=>{
 if(view!=='viewer'||!running)return;
 el('position').stepUp();setInspection();if(+el('position').value>=164)stopInspection();
},200);
const draw=chart(settings);
const signed=n=>(n>=0?'+':'')+Math.round(n);
function publish(g,target){
 settings.solution=g;
 const panel=el('result');
 panel.dataset.ok=String(g?.status==='Reachable');
 if(!g){delete panel.dataset.template;panel.textContent='No final glide · check goal, fix and wind';return}
 const row=(a,b)=>'<div><span>'+a+'</span><b>'+b+'</b></div>';
 const html='<strong>'+g.status+'</strong>'+
  row('To <span id="destination"></span>',(g.distance/1000).toFixed(2)+' km')+
  row('Speed · CAS',g.cas+' km/h'+(g.cas===210?' · limit':''))+
  row('Arrival MSL',Math.round(g.arrival)+' m')+
  row('Above field',signed(g.above)+' m')+
  row('After reserve',signed(g.margin)+' m')+
  row('Min. terrain gap',g.gap?'Unknown':signed(g.min)+' m')+
  row('Time',Math.round(g.seconds)+' s')+
  row('Along-track wind',g.tail.toFixed(1)+' m/s')+
  '<small>'+(isEs()?'AS 33 Es · 400 kg':'AS 33 Me · 495 kg')+' · clean, steady glide. No turn, acceleration or vertical air. Sampled terrain only.</small>';
 if(panel.dataset.template!==html){panel.innerHTML=html;panel.dataset.template=html}
 const destination=target?.code||target?.name||target?.id||'—';
 if(el('destination').textContent!==destination)el('destination').textContent=destination;
}
settings.clear=()=>{
 publish(null);el('mc').disabled=true;el('sensor').textContent='';el('warning').textContent='';
 settings.telemetry=null;settings.wind=null;
 for(const b of pages)b.disabled=true;
};
el('mc').oninput=()=>{
 if(!active||active.menu||active.configEdit!=null)return;
 active.edit=Number(el('mc').value);active.commit();invalidate();
};
settings.configure=(key,val)=>{
 settings.thermal[key]=val;
 const input=el(key==='enabled'?'thermal':key);
 if(input.type==='checkbox')input.checked=val;else input.value=val;
 invalidate();
};
el('reserve').onchange=()=>settings.configure('reserve',Number(el('reserve').value));
el('zone').onchange=()=>settings.configure('zone',el('zone').checked);
el('mode').onchange=()=>{
 if(!active||active.menu||active.configEdit!=null)return;
 const count=(el('mode').selectedIndex-active.mode+7)%7;
 for(let i=0;i<count;i++)active.action('mode',1);
 invalidate();
};
el('cup').value=exampleCup;
function applyTask(save=false){
 try{
  const source=el('cup').value,route=parseCup(source,field);
  if(save)localStorage.setItem('ridgewings.lx.practice',source);
  settings.route=route;settings.fixture=approach(90);seek();invalidate();
  el('cupStatus').textContent=(save?'Saved · ':'Loaded · ')+route.title+' · '+route.legs.length+' gates';
 }catch(e){el('cupStatus').textContent=e.message+' · previous task retained'}
}
el('load').onclick=()=>applyTask();el('save').onclick=()=>applyTask(true);
el('restore').onclick=()=>{
 try{el('cup').value=localStorage.getItem('ridgewings.lx.practice')??exampleCup;applyTask()}
 catch{el('cupStatus').textContent='Local storage unavailable'}
};
el('wind').onchange=seek;
el('airframe').onchange=()=>{pause();bench.reset();bench.advance(120*240);seek();update()};
settings.draw=(c,s)=>{
 active=s;
 const n=s.nav,f=s.frame;
 const polar=isEs()?esPolar:mePolar;
 el('aptPages').hidden=s.mode!==0;
 el('result').hidden=s.mode>=3;
 el('airframe').disabled=view!=='bench';
 const wind=settings.wind=Number.isFinite(f.windEast)?{east:f.windEast,north:f.windNorth,method:'Fixture'}:s.soaring.wind;
 const components=wind&&windComponents(wind.east,wind.north,n.track);
 const circle=s.soaring.active&&s.mode<=2;
 el('mode').selectedIndex=s.mode;
 el('mode').disabled=!!s.menu||s.configEdit!=null;
 const alert=airspace(s,settings);
 const real=warningFor({...f,fix:n.fix});
 settings.regional=real;
 el('warning').textContent=alert==='Off'?'':'SIM ZONE · '+alert+' · 1100–1650 m MSL';
 if(real)el('warning').textContent+='  Snapshot · '+real.name+' · '+real.status+' · activity unknown';
 if(s.mode===6){
  s.near=n.fix?(f.airports??[]).filter(p=>p.landable!==false).map(p=>{
   const distance=Math.hypot(p.x-f.x,p.z-f.z);
   const g=wind&&n.fix===3?finalGlide(polar,{...f,windEast:wind.east,windNorth:wind.north},p.id==='ENLB'?field:p,s.mc,settings.thermal.reserve,settings.provider.height):null;
   return {p,g,distance};
  }).sort((a,b)=>s.byDistance?a.distance-b.distance:(b.g?.margin??-Infinity)-(a.g?.margin??-Infinity)||a.distance-b.distance):[];
  s.page=Math.min(s.page,Math.max(0,s.near.length-1));
 }
 settings.telemetry={menu:s.menu,bank:s.bank,wide:s.wide,legs:s.course.legs.map(p=>p.name),circle,turns:s.soaring.turn?.circles??0,climbs:s.soaring.climbs,wind,mode:s.mode,page:s.page,index:s.course.index,target:s.target?.name,alert,stats:s.stats.air?.seconds,near:s.near.map(r=>r.p.name)};
 el('sensor').textContent=(Number.isFinite(f.bank)?'Bank '+f.bank.toFixed(1)+'° · ':'')+(circle?'Circling · ':'')+(wind?.method??'Wind')+' '+describeWind(wind)+(components?' · cross '+components.cross.toFixed(1)+' m/s':'')+(s.soaring.mean==null?'':' · last '+s.soaring.climbs.length+' mean '+s.soaring.mean.toFixed(2)+' m/s');
 const g=s.stage==='run'&&s.bus&&s.mode<=2&&s.target&&n.fix===3&&f.airborne
  ?s.mode===2?taskGlide(polar,{...f,windEast:wind?.east,windNorth:wind?.north},s.course.legs.slice(s.course.index),s.mc,settings.thermal.reserve,settings.provider.height)
  :finalGlide(polar,{...f,windEast:wind?.east,windNorth:wind?.north},s.target.id==='ENLB'?field:s.target,s.mc,Number(el('reserve').value),settings.provider.height):null;
 publish(g,s.mode===2?s.course.legs.at(-1):s.target);
 if(s.mode===2&&s.course.finished!=null)el('result').textContent=(s.course.manualLeg?'Manual route ended · ':'Task finished · ')+s.course.events.length+' gates';
 if(s.mode===2&&g)el('result').querySelector('strong').textContent='Task finish · '+g.status;
 el('mc').disabled=!!s.menu||s.configEdit!=null||s.stage!=='run'||!s.bus;
 el('mc').value=s.mc;el('mcValue').value=s.mc.toFixed(1)+' m/s';
 const ok=overlay(c,s,settings)||draw(c,s);
 if(real&&!s.menu){
  c.save();c.fillStyle='#922634';c.fillRect(0,182,480,32);
  c.fillStyle='white';c.textAlign='center';c.font='bold 18px Arial';c.fillText(real.status+' · '+real.name+' · snapshot',240,204,465);c.restore();
 }
 if(!['Off','Clear'].includes(alert)){
  c.save();c.fillStyle=alert==='Inside'||alert==='Imminent'?'#a92532':'#994705';c.fillRect(0,98,480,30);
  c.fillStyle='#fff';c.font='bold 17px Arial';c.textAlign='center';c.fillText('SIM ZONE   /   '+alert.toUpperCase()+'   1100–1650 m',240,119);c.restore();
 }
 if(ok&&s.mode<3&&s.displayWidth){
  el('orientation').value=s.goalUp?'goal':s.northUp?'north':'track';
  el('range').value=Number(s.displayWidth.toFixed(2))+' km';
 }
 for(const b of pages){
  b.disabled=!ok||s.mode!==0||!!s.menu;
  b.setAttribute('aria-pressed',String(!circle&&!b.disabled&&Number(b.dataset.page)===s.page));
 }
 return ok;
};
function invalidate(){
 settings.version++;
 if(view==='bench'&&settings.provider)bench.draw(ctx);
}
function update(){
 for(const id of ['shadows','terrain','roads','water','track','path','auto'])settings[id]=el(id).checked;
 settings.palette=el('palette').value;settings.offset=Number(el('offset').value);
 settings.layerKey=[settings.palette,settings.offset,settings.shadows,settings.terrain,settings.water,settings.roads].join();
 el('offsetRead').value=settings.offset+' m';
 invalidate();
}
function command(key,direction=1){
 if(!active)return;

 active.action(key,direction);invalidate();
}
for(const [row,left,right,start] of [['topKeys','volume','mode',1],['bottomKeys','zoom','page',5]]){
 for(const key of [left,1,2,3,4,right]){
  const b=document.createElement('button');el(row).append(b);
  if(typeof key==='number'){
   const i=start+key-1;b.textContent=i===4?'⏻':i;b.title='Key '+i;b.onclick=()=>command('key'+i);
  }else{
   b.textContent=key==='volume'?'VOL':key.toUpperCase();b.className='dial';
   b.onclick=e=>command(key,e.shiftKey?-1:1);
   b.onwheel=e=>{e.preventDefault();const dy=e.deltaY||(e.shiftKey?e.deltaX:0);if(!dy)return;command(key,(dy<0?1:-1)*(e.shiftKey?-1:1))};
  }
 }
}
function show(mode){
 if(mode===view)return;pause();stopInspection();
 el('inspection').hidden=mode!=='viewer';
 el('replay').hidden=el('taskEditor').hidden=mode!=='bench';
 for(const b of pages){b.disabled=true;b.setAttribute('aria-pressed','false')}
 settings.clear();el('trial').hidden=mode!=='bench'||el('scenario').value!=='approach';
 frame?.remove();active=null;view=mode;
 for(const b of document.querySelectorAll('nav button'))b.setAttribute('aria-pressed',String(b.dataset.view===mode));
 el('bench').hidden=mode!=='bench';
 el('session').textContent=mode==='live'?'Live JSBSim telemetry · Bjorli':mode==='viewer'?'AS 33 Me · inspection data':'Simulated approach · Bjorli';
 if(mode==='bench'){active=bench;invalidate();return}
 if(mode==='viewer')setInspection();
 frame=document.createElement('iframe');frame.title='RidgeWings AS 33 Me';
 frame.src=mode==='viewer'?'/aircraft/as33-me/view.html#navigation':'/?location=bjorli&aircraft=as33me&preview=cockpit';
 el('stage').append(frame);
}
try{
 settings.provider=await kartverket();
 const h=settings.provider.height(0,0);if(!Number.isFinite(h))throw Error('Missing ENLB elevation');
 settings.fixture=approach(90);
 el('source').textContent=settings.provider.title;
 el('message').textContent=settings.provider.title+' · 16 × 16 km. ENLB terrain at origin '+h.toFixed(1)+' m MSL.';
 window.ridgeMaps=settings;
 bench.advance(120*240);seek();update();
 el('session').textContent='Simulated approach · Bjorli';
 el('time').oninput=()=>{pause();seek()};
 el('play').onclick=()=>{playing=!playing;el('play').textContent=playing?'Pause':'Play ×5'};
 el('restart').onclick=()=>{pause();el('time').value=0;seek()};
 el('scenario').onchange=()=>{
  pause();const turn=el('scenario').value!=='approach';
  const flight=el('scenario').value==='flight';
  el('time').max=flight?164:turn?120:220;el('time').value=flight?136:90;
  el('trial').hidden=turn;
  el('session').textContent=flight?'Recorded JSBSim · imposed uniform updraft':turn?'Synthetic thermal · Bjorli':'Simulated approach · Bjorli';seek();
 };
 for(const key of ['angle','thermal','width'])el(key).onchange=()=>{
  settings.thermal={...settings.thermal,angle:Number(el('angle').value),width:Number(el('width').value),enabled:el('thermal').checked};
  if(view==='bench')seek();else invalidate();
 };
 for(const b of pages)b.onclick=()=>{
  if(!active||active.mode||active.menu)return;
  if(active.soaring.active)active.soaring.exit();
  const delta=(Number(b.dataset.page)-active.page+3)%3;
  if(delta)command('page',delta===1?1:-1);else invalidate();
 };
 for(const id of ['shadows','terrain','water','roads','track','path','auto','offset','palette'])el(id).onchange=update;
 el('in').onclick=()=>command('zoom');el('out').onclick=()=>command('zoom',-1);
 el('orientation').onchange=e=>{
  if(!active)return;active.northUp=e.target.value==='north';active.goalUp=e.target.value==='goal';invalidate();
 };
 for(const button of document.querySelectorAll('nav button'))button.onclick=()=>show(button.dataset.view);
 setInterval(()=>{
  if(view!=='bench')return;
  if(playing){
   playPhase=!playPhase;if(!playPhase)return;
   if(+el('time').value>=+el('time').max)pause();
   else{
    const dismissed=bench.soaring.turn?.dismissed;
    el('time').stepUp();bench.advance(bench.tick+120);seek(true);
    if(dismissed){bench.soaring.exit();bench.draw(ctx)}
    return;
   }
  }
  const old=[bench.stage,bench.menu,bench.labels,bench.toast].join();
  bench.advance(bench.tick+12);bench.frame.tick=bench.tick;
  if(old!==[bench.stage,bench.menu,bench.labels,bench.toast].join()||!['run','off'].includes(bench.stage))bench.draw(ctx);
 },100);
}catch(e){el('message').textContent='Terrain unavailable · '+e.message;console.error(e)}

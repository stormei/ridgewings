import {readFileSync,writeFileSync,copyFileSync} from 'node:fs';
const site=new URL('../../tmp/lx-maps/site/',import.meta.url);
for(const name of ['flight-panel.mjs','mouse-keys.mjs'])copyFileSync(new URL(name,import.meta.url),new URL('ridgewings/'+name,site));
function edit(file,from,to){
 const path=new URL(file,site),s=readFileSync(path,'utf8');
 if(!s.includes(from))throw Error(file+' missing '+from);
 writeFileSync(path,s.replace(from,()=>to));
}
const lx='src/flight/instruments/lx/',game='src/app/game.js';
edit(lx+'prototype.js','extends operational(Computer)','extends withKeys(operational(Computer))');
edit(lx+'prototype.js','import {operational}',"import {withKeys} from '../../../../ridgewings/mouse-keys.mjs';\nimport {operational}");
edit(lx+'surface.js','import {modes',"import {drawKeys} from '../../../../ridgewings/mouse-keys.mjs';\nimport {modes");
edit(lx+'surface.js',' if(s.labels){',' if(drawKeys(c,s,box,text))return;\n if(s.labels){');
edit(game,'import {bindAS33LXInteraction}',"import {createFlightPanel} from '../../ridgewings/flight-panel.mjs';\nimport {bindAS33LXInteraction}");
edit(game,'as33NavigationPanel=createLXControlPanel(visual.navigation);','as33NavigationPanel=isMe?createFlightPanel(visual.navigation,()=>running&&cockpitView&&!weatherOpen):createLXControlPanel(visual.navigation);');
edit('ridgewings/main.mjs','import records',"import {adjusted} from './mouse-keys.mjs';\nimport records");
edit('ridgewings/main.mjs','const polar=isEs()?esPolar:mePolar;','s.polar=isEs()?esPolar:mePolar;s.mass=isEs()?400:495;const polar=adjusted(s.polar,s.mass,s.water,s.bugs);');
edit('ridgewings/main.mjs',"' · clean, steady glide.","' · steady glide.");
edit('ridgewings/main.mjs',"isEs()?'AS 33 Es · 400 kg':'AS 33 Me · 495 kg'","(isEs()?'AS 33 Es · ':'AS 33 Me · ')+((isEs()?400:495)+active.water)+' kg · '+active.bugs+'% bugs'");
// The desktop mouse substitutes a click for one detent. Keep physical wheel direction.
edit(lx+'hardware.js','const command=control[', "if(instrument.experimental&&control.rotate&&gesture==='click')gesture='rotate';\n  const command=control[");
edit('src/flight/instruments/cockpit-interaction.js',"control.rotate?' · scroll to turn · click to press · Shift reverses'","control.rotate?(control.mouseStep?' · scroll or click to turn · Shift reverses':' · scroll to turn · click to press · Shift reverses')");
edit('aircraft/as33/lx9070-controls.js','if(i<4)return {...item,rotate:', 'if(i<4)return {...item,mouseStep:true,rotate:');
// Development-only projection for the mouse test. Exposes no state mutation.
edit('aircraft/as33/lx9070-controls.js',' const releasePick=',` if(import.meta.env.DEV&&navigation.experimental)window.lxPoint=cmd=>{
  const ctrl=bindings.find(b=>cmd==='screen'?b.screen:b.click===cmd||b.rotate===cmd);
  const o=ctrl.nodes.map(n=>model.getObjectByName(n)).find(Boolean);
  o.geometry.computeBoundingBox();const p=o.geometry.boundingBox.getCenter(new Vector3());
  o.localToWorld(p).project(camera);const r=canvas.getBoundingClientRect();
  return [r.left+(1+p.x)*r.width/2,r.top+(1-p.y)*r.height/2];
 };
 const releasePick=`);
// A slightly higher seated eye in this isolated Me flight clears the stick grip.
// Do not bypass occlusion, reposition the aircraft or move any cockpit part.
edit(game,'cockpitOffset.copy(visual.eye);','cockpitOffset.copy(visual.eye);if(isMe&&parent.ridgeMaps)cockpitOffset.y+=.04;');
const chart='ridgewings/chart.mjs';
edit(chart,'const climbing=s.soaring.active','const pan=s.menu==="PAN"?s.pan:null,origin=pan??f;\n  const climbing=!pan&&s.soaring.active');
edit(chart,'const page=climbing?0:task?','const page=climbing||pan?0:task?');
edit(chart,'const angle=s.goalUp','const angle=pan?pan.angle:s.goalUp');
edit(chart,'const range=climbing?', 'const range=pan?pan.range:climbing?');
edit(chart,'s.displayWidth=range;', 'if(!pan)s.displayWidth=range;');
edit(chart,'const tile=layer(f,range);','const tile=layer(origin,range);');
edit(chart,'const pos=(x,z)=>','const pos=(x,z,f=origin)=>');
edit(chart,'if(settings.track&&n.track!=null)','if(!pan&&settings.track&&n.track!=null)');
edit(chart,'line([[240,cy],goal]', 'line([pos(f.x,f.z),goal]');
edit(chart,'c.translate(240,cy);','c.translate(...pos(f.x,f.z));');
edit(chart,'settings.auto&&!climbing','settings.auto&&!climbing&&!pan');
edit(chart,"text('CAS '+g.cas,","text('CAS '+Math.round(g.cas),");
edit('ridgewings/main.mjs',"g.cas+' km/h'","Math.round(g.cas)+' km/h'");
const input='src/flight/instruments/cockpit-interaction.js';
edit(input,'press={control,x:e.clientX','press={control,time:e.timeStamp,x:e.clientX');
edit(input,"execute(control,'click',e.shiftKey?-1:1)","execute(control,control.canHold&&e.timeStamp-p.time>=4000?'hold':'click',e.shiftKey?-1:1)");
edit(input,"const handlers=[['pointerdown',down]","const handlers=[['dblclick',e=>{if(pick(e))consume(e)}],['pointerdown',down]");
edit('aircraft/as33/lx9070-controls.js',"return {...item,label:'Key '+key","return {...item,canHold:key===4,label:'Key '+key");
edit(lx+'hardware.js',"const command=control[","const command=gesture==='hold'?'powerHold':control[");

edit(lx+'prototype.js','extends withKeys(operational(Computer))','extends racingControls(withKeys(operational(Computer)))');
edit(lx+'prototype.js','import {withKeys}',"import {racingControls} from '../../../../ridgewings/task-screen.mjs';\nimport {withKeys}");

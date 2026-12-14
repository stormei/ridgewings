const fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('playwright'),sharp=require('sharp');
const path=require('node:path'),base=path.resolve(__dirname,'../../tmp/lx-final'),out=process.env.LX_OUTPUT||base;
(async()=>{
 const started=new Date().toISOString();
 const b=await chromium.launch({channel:'chrome',headless:true});
 try{
 const warnings=new Set();
 const page=await b.newPage({viewport:{width:1440,height:980}}),errors=[],posts=[];
 page.on('response',r=>{if(r.url().includes('.glb')&&r.headers()['content-type']?.includes('text/html'))warnings.add(new URL(r.url()).pathname)});
 page.on('pageerror',e=>{errors.push(String(e));console.log('error',String(e).slice(0,160))});
 page.on('request',r=>{if(r.method()==='POST')posts.push(r.url().split('?')[0])});
 const capture=async name=>{const bytes=await page.screenshot({path:out+'/'+name+'.png'});await sharp(bytes).resize(820).jpeg({quality:90}).toFile(out+'/'+name+'.jpg')};
 const wait=async n=>page.evaluate(async n=>{for(let i=0;i<n;i++)await new Promise(requestAnimationFrame)},n);
 const pick=id=>page.locator('#'+id);
 await page.goto('http://127.0.0.1:4198/ridgewings/');
 await page.waitForFunction(()=>window.ridgeMaps?.provider,null,{timeout:12000});
 await capture('kartverket');
 const digest=()=>page.evaluate(async()=>{const c=document.querySelector('canvas');return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',c.getContext('2d').getImageData(0,0,480,800).data))).join('.')});
 const B=await digest();
 const report={started,browser:b.version(),initialSheetMs:await page.evaluate(()=>window.ridgeMaps.sheetMs)};
 assert.equal(await page.locator('input[type=file]').count(),0);
 report.terrain=await page.evaluate(()=>{
  const p=window.ridgeMaps.provider;
  return {source:p.title,origin:p.height(0,0),start:p.height(2160,-1200),outside:p.height(9000,0)};
 });
 assert.match(report.terrain.source,/Kartverket/);assert.equal(report.terrain.outside,null);
 const select=n=>page.locator('[data-page="'+n+'"]');
 const dial=page.getByRole('button',{name:'PAGE',exact:true});
 await dial.click();await capture('data');assert.equal(await select(1).getAttribute('aria-pressed'),'true');
 await dial.click();await capture('profile');assert.equal(await select(2).getAttribute('aria-pressed'),'true');
 assert.notEqual(await digest(),B);
 await dial.click();assert.equal(await digest(),B);
 await dial.click({modifiers:['Shift']});assert.equal(await select(2).getAttribute('aria-pressed'),'true');
 const solution=()=>page.evaluate(()=>window.ridgeMaps.solution);
 report.scenarios=[];
 for(const wind of ['0','-10','10']){
  await pick('wind').selectOption(wind);
  for(const mc of [0,1,2]){
   await pick('mc').fill(String(mc));
   const g=await solution();assert.equal(g.mc,mc);assert.equal(g.status,'Reachable');
   report.scenarios.push(g);
   if(wind==='0')await capture('mc'+mc);
  }
 }
 const flights=JSON.parse(fs.readFileSync(base+'/tracks.json'));
 report.flights=await page.evaluate(tracks=>tracks.map(({track,...flight})=>{
  const gaps=track.map(p=>p.altitudeM-window.ridgeMaps.provider.height(p.x,p.z));
  return {...flight,min:Math.min(...gaps)};
 }),flights);
 for(const [i,r] of report.flights.entries()){
  assert(Math.abs(r.actual-report.scenarios[i].arrival)<2);assert(r.min>0);
 }
 await pick('wind').selectOption('0');await pick('mc').fill('1');
 await pick('time').fill('180');await capture('glide');
 await pick('time').fill('210');await capture('arrival');assert.equal(await solution(),null);
 await pick('time').fill('90');await select(0).click();assert.equal(await digest(),B);
 report.redrawMs=await page.evaluate(()=>{
  const slider=document.getElementById('time'),values=[];
  document.querySelector('[data-page="2"]').click();
  for(let i=0;i<60;i++){
   const t=performance.now();slider.value=90+i;slider.dispatchEvent(new Event('input'));
   values.push(performance.now()-t);
  }
  return values;
 });
 await pick('time').fill('90');await select(0).click();
 await page.locator('#mapSettings summary').click();await pick('shadows').click();assert.notEqual(await digest(),B);await pick('shadows').click();
 await page.locator('#mapSettings summary').click();await pick('orientation').selectOption('track');await pick('in').click();assert.equal(await pick('auto').isChecked(),false);await pick('auto').click();
 await page.locator('#mapSettings summary').click();await pick('terrain').click();await pick('terrain').click();await page.locator('#mapSettings summary').click();
 await pick('orientation').selectOption('north');await pick('auto').click();await pick('out').click();
 await pick('auto').check();
 console.log(report.terrain);
 if(process.env.LX_OUTPUT){
  const state=()=>page.evaluate(()=>window.ridgeMaps.telemetry);
  await pick('airframe').selectOption('es');
  const tracks=JSON.parse(fs.readFileSync(out+'/../tracks.json'));
  report.es=[];
  for(const flight of tracks){
   await pick('mc').fill(String(flight.mc));
   const g=await solution();assert.equal(g.cas,flight.cas);assert(Math.abs(g.arrival-flight.actual)<2);
   report.es.push({mc:g.mc,cas:g.cas,arrival:g.arrival,actual:flight.actual,error:flight.actual-g.arrival});
  }
  await select(2).click();await capture('es');
  await pick('airframe').selectOption('me');
  await select(2).click();
  for(const dir of ['right','left']){
   await pick('scenario').selectOption(dir);
   const t=report[dir]=await state();
   assert(t.circle&&t.wind.drift?.method==='Drift'&&t.turns===3);
   assert(Math.abs(t.wind.east-4)<.1&&Math.abs(t.wind.north+3)<.1);
   await page.mouse.move(50,20);await capture(dir);
   await page.getByRole('button',{name:dir==='right'?'PAGE':'ZOOM',exact:true}).click();
   const after=await state();assert(!after.circle&&after.page===2);
   await pick('time').fill('115');assert.equal((await state()).climbs.length,1);
  }
  report.circles=[];
  for(const plane of ['me','es']){
   await pick('airframe').selectOption(plane);
   await pick('scenario').selectOption('flight');
   await pick('time').fill('136');
   const metrics=await state();report.circles.push(metrics);
   assert(metrics.circle&&metrics.wind.method==='Speed fit');
   assert(Math.abs(metrics.wind.east-4)<.1&&Math.abs(metrics.wind.north+3)<.1);
   await capture('circles-'+plane);
   await pick('time').fill('164');
   const end=await state();assert(!end.circle&&end.climbs.length===1);
   report.circles.at(-1).completed=end.climbs;
  }
  await pick('airframe').selectOption('me');
  await pick('scenario').selectOption('approach');
 }
 if(process.env.LX_OUTPUT){
  const state=()=>page.evaluate(()=>window.ridgeMaps.telemetry);
  const mode=name=>pick('mode').selectOption(name);
  const key=i=>page.locator('#topKeys button').nth(i).click();
  await mode('TSK');report.task=await state();assert.equal(report.task.target,'VALLEY');
  await pick('zone').check();assert.equal((await state()).alert,'Imminent');await capture('task');
  await pick('time').fill('130');assert.equal((await state()).alert,'Inside');await capture('inside');
  await pick('zone').uncheck();await pick('time').fill('220');assert.equal((await state()).index,3);await capture('finish');
  await pick('time').fill('90');await mode('STAT');assert.equal((await state()).stats,90);await capture('stats');
  await mode('SETUP');await key(1);await key(1);await dial.click();await capture('setup');
  await page.locator('#bottomKeys button').nth(4).click();assert(await pick('thermal').isChecked());
  await mode('INFO');await dial.click();await capture('position');
  await mode('NEAR');assert.deepEqual((await state()).near,['BJORLI']);await capture('near');
  await key(1);await key(1);assert.equal((await state()).mode,0);
  await page.locator('#taskEditor summary').click();await pick('save').click();
  await pick('cup').fill('invalid');await pick('load').click();assert.match(await pick('cupStatus').innerText(),/retained/);
  await pick('restore').click();assert.match(await pick('cupStatus').innerText(),/3 gates/);
  await page.locator('#taskEditor summary').click();
 }
 await page.locator('[data-view=viewer]').click();
 const fr=page.frameLocator('iframe');await fr.getByText('Cockpit / LX9070',{exact:true}).waitFor({timeout:60000});
 await wait(16);await capture('viewer');
 const lcd=()=>page.evaluate(()=>document.querySelector('iframe').contentDocument.querySelector('[data-lx-panel] canvas')?.width);
 assert.equal(await lcd(),480);
 const cockpit=async()=>require('node:crypto').createHash('sha256').update(await page.locator('iframe').screenshot()).digest('hex');
 const before=await cockpit();
 await select(2).click();await wait(15);await capture('viewer-profile');
 report.cockpitChanged=before!==await cockpit();assert(report.cockpitChanged);
 assert.equal(await select(2).getAttribute('aria-pressed'),'true');
 if(process.env.LX_OUTPUT){
  await pick('recorded').click();
  await page.waitForFunction(()=>window.ridgeMaps.telemetry.circle===true,null,{timeout:6000});
  await wait(8);await capture('cockpit-circle');
  report.cockpitThermal=await page.evaluate(()=>window.ridgeMaps.telemetry);
  assert.equal(report.cockpitThermal.wind.method,'Speed fit');
  await pick('position').fill('164');
  await page.waitForFunction(()=>!window.ridgeMaps.telemetry.circle,null,{timeout:6000});
  await wait(8);await capture('cockpit-exit');
  await pick('recorded').click();
 }
 if(process.argv.includes('--live')){
  await page.locator('[data-view=live]').click();
  await page.waitForFunction(()=>document.querySelector('iframe').contentWindow.readLX?.()?.tick>100,null,{timeout:90000});
  await wait(12);await capture('live');
  report.live=await page.evaluate(()=>document.querySelector('iframe').contentWindow.readLX());
  console.log(report.live);assert.equal(report.live.id,'ENLB');assert(report.live.gs>0);
  await select(1).click();await wait(15);await capture('live-data');
  await select(2).click();await wait(15);await capture('live-profile');
  report.after=await page.evaluate(()=>document.querySelector('iframe').contentWindow.readLX());
  report.liveGlide=await solution();assert(report.liveGlide?.cas>0);
  assert.equal(report.after.page,2);assert(report.after.tick>report.live.tick);
 }
 report.missingModels=[...warnings];report.errors=errors;report.postRequests=posts;report.finished=new Date().toISOString();
 fs.writeFileSync(out+'/validation.json',JSON.stringify(report,null,2));assert.equal(errors.length,0);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

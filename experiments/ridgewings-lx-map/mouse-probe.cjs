// Extend the existing live flight before closing its browser. Project the real
// exported meshes, then use Playwright mouse events, never instrument actions.
async function exercise(page,out){
 const fs=require('node:fs'),assert=require('node:assert/strict');
 const f=page.frames().find(f=>f.url().includes('preview=cockpit'));
 const log=[],fail=[];
 const record=async(name,condition,shot=false)=>{
  await f.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  const s=await f.evaluate(()=>window.readLX());
  log.push({name,...s});if(!condition(s))fail.push(name);
  fs.writeFileSync(out+'/clicks.json',JSON.stringify({log,fail},null,1));
  if(shot)await page.screenshot({path:out+'/'+name+'.png'});
  return s;
 };
 const click=async cmd=>f.locator('[data-lx="'+cmd+'"]').click({timeout:4000});
 const point=async cmd=>{
  const box=await page.locator('iframe').boundingBox();
  const [x,y]=await f.evaluate(k=>window.lxPoint(k),cmd);
  await page.mouse.click(box.x+x,box.y+y);
 };
 await record('start',s=>s.tick>100);
 await point('key7');await record('reveal',s=>s.labels&&s.menu==='',true);
 await point('key7');await record('physical-mc',s=>s.menu==='MC',true);
 await point('page');await record('detent',s=>s.editMC===1.1);
 await point('key5');await record('saved',s=>!s.menu&&s.mc===1.1);
 await point('screen');
 const button=f.getByRole('button',{name:'Close LX9070'});
 if(!await button.isVisible()){
  fail.push('screen');await f.locator('#open').click({timeout:4000});
 }
 await record('panel',s=>s.tick>log[0].tick,true);
 await click('key7');await record('keys',s=>s.labels,true);
 await click('key7');await click('page');await record('editor',s=>s.menu==='MC'&&s.editMC===1.2,true);
 await click('key8');await click('page');await record('load',s=>s.tab===1,true);
 await click('key6');await click('key8');await click('page');await click('key6');await click('key5');
 await record('commit',s=>s.mc===1.2&&!s.menu&&!s.water&&!s.bugs);
 await click('key5');await click('key5');await click('page');await record('map-settings',s=>!s.northUp&&s.menu==='MAP',true);
 await click('key5');await click('key6');await click('key6');await record('wind',s=>s.menu==='WIND',true);await click('key5');
 await click('key8');await click('key8');await record('select',s=>s.menu==='SELECT');await click('key8');
 await click('key4');await click('key4');await record('more',s=>s.bank===1,true);
 await click('key5');await record('confirm',s=>s.menu==='OFF');await click('key8');
 await click('key4');await click('key4');await click('key1');
 await click('mode');await click('page');await click('zoom');await click('key8');
 await record('pan',s=>s.menu==='PAN'&&s.pan?.info===1&&s.mode==='APT');
 await click('key5');
 await click('mode');await record('waypoints',s=>s.mode==='WPT');
 await f.locator('[data-lx="mode"]').click({modifiers:['Shift']});
 await click('zoom');await click('page');await record('back',s=>s.mode==='APT'&&s.page===1&&s.mc===1.2);
 const press=async(...keys)=>{for(const key of keys)await click('key'+key)};
 await click('mode');await click('mode');
 await record('tsk-live',s=>s.mode==='TSK'&&s.taskSize===3,true);
 await press(8,8,4,5);
 await record('tsk-reverse',s=>s.menu==='EDIT'&&s.draft?.legs[0].name==='BJORLI',true);
 await press(4,4,7);
 await record('tsk-apply',s=>!s.menu&&s.target==='BJORLI');
 await press(4,4,3);await record('tsk-next',s=>s.taskIndex===1&&s.target==='VALLEY');
 await press(4,4,2);await record('tsk-prev',s=>s.taskIndex===0&&s.target==='BJORLI');
 await press(8,8,4,5,4,4,7);
 await record('tsk-restore',s=>s.target==='START');
 await press(1,1,8);
 await record('region-live',s=>s.wide&&s.menu==='AIRSPACE'&&!!s.sectorName);
 for(let i=0;i<3;i++)await click('page');
 await record('molde',s=>s.sectorName==='Molde TIZ',true);
 await press(5);
 for(let i=0;i<2;i++)await f.locator('[data-lx="mode"]').click({modifiers:['Shift']});
 await button.click();await f.locator('#open').click();await page.keyboard.press('Escape');
 await record('closed',s=>s.tick>log[0].tick&&s.stage==='run');
 assert(!await button.isVisible());assert.deepEqual(fail,[]);
}
module.exports=exercise;

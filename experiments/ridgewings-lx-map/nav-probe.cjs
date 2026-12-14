const assert=require('node:assert/strict'),fs=require('node:fs');
module.exports=async function(page,capture,out){
 const log=[];
 const check=async(name,condition,photo=true)=>{
  const s=await page.evaluate(()=>{
   const c=window.ridgeMaps,g=c.solution;
   return {...c.telemetry,finish:g?.arrival,distance:g?.distance,segments:g?.segments?.length};
  });
  log.push({name,...s});fs.writeFileSync(out+'/menus.json',JSON.stringify(log,null,1));
  if(photo)await capture(name);
  assert(condition(s),name);
 };
 const hit=async(...keys)=>{
  for(const k of keys)await page.locator(k<5?'#topKeys button':'#bottomKeys button').nth(k<5?k:k-4).click();
 };
 const turn=()=>page.locator('#bottomKeys button').last().click();
 await check('task-map',s=>s.target==='VALLEY'&&s.segments===2&&s.distance>2400);
 for(let i=1;i<=4;i++){await turn();await check('task-'+i,s=>s.page===i)}
 await turn();await hit(8,8);await check('task-edit',s=>s.menu==='EDIT');
 await hit(4,5,4,4,5);await check('cancel',s=>!s.menu&&s.legs[0]==='START',false);
 await hit(8,8,4,5,4,4,7);await check('invert',s=>!s.menu&&s.legs[0]==='BJORLI',false);
 await hit(8,8,4,5,4,4,7);
 await hit(1,1,8);await check('regional',s=>s.menu==='AIRSPACE'&&s.wide);
 await hit(5);await check('restored',s=>s.target==='VALLEY'&&!s.menu,false);
};

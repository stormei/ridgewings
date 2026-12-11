// Supplemental diagnostics only. Use after selection and reserve scoring.
// Both engines are loaded from their frozen sources and see identical forcing.
import {pathToFileURL} from 'node:url';
const [candidatePath,baselinePath]=process.argv.slice(2);
const asUrl=path=>pathToFileURL(path+'/');
const candidate=asUrl(candidatePath), baseline=asUrl(baselinePath);
const {allenLayer}=await import(new URL('experiments/atmospheric-physics-challenge/verification/allen.mjs',candidate));
const si={wStar:2.56,zi:1401};
const position={x:650,y:600,z:650};
function make(create) {
  const f=create({height:()=>0,isWater:(x,z)=>x<0||x>=1300||z<0||z>=1300,seed:731,
    clocked:true,mechanicalBoundary:true});
  f.configure({atmosphere:'fair',terrainFlow:true,windFrom:270,windMps:8,turbulence:0,ridge:1,
    cloudBase:1600,cover:.38,hourOfDay:14,sun:{x:0,y:1,z:0}});
  return f;
}

const models=[];
for(const url of [baseline,candidate]){
  const {createSoaringWeather}=await import(new URL('soaring-weather.js',url));
  const f=make(createSoaringWeather);
  for(let t=0;t<=300;t+=10) {
    f.setTime(t);
    f.advanceThermals?.(position);
    f.sample(position);
  }
  models.push(f);
}
const normalized=[];
for(const height of [300,600,1000]) {
  const reference=allenLayer(height,si);
  const n=80;
  const dr=reference.r2/n;
  const radii=Array.from({length:n},(_,i)=>(i+.5)*dr);
  const angles=Array.from({length:72},(_,i)=>i*2*Math.PI/72);
  const centre=models.map(f=>f.sources({...position,y:height},false).find(s=>s.id==='0:0'));
  const sample=r=>(a,i)=>models[i].thermal({x:centre[i].x+r*Math.cos(a),y:height,z:centre[i].z+r*Math.sin(a)},false);
  const stats=models.map((_,i)=>{
    if(!centre[i])return {mean:null,peak:null,zero:null,min:null};
    let peak=-Infinity, integral=0;
    for(const radius of radii) {
      let circum=0;
      for(const angle of angles) {
        const w=sample(radius)(angle,i);
        peak=Math.max(peak,w);circum+=w;
      }
      integral+=circum/angles.length*radius*dr;
    }
    let zero=0,min=Infinity;
    for(let r=0;r<=4*reference.r2;r+=.25){
      const w=sample(r)(Math.PI/2,i);
      if(w<=0&&zero===0)zero=r;
      min=Math.min(min,w);
    }
    return {peak:peak/si.wStar,mean:2*integral/(reference.r2**2*si.wStar),zero,min:min/si.wStar};
  });
  const [pre,post]=stats;
  let allenZero=0,allenMin=Infinity;
  for(let r=0;r<=reference.r2*4;r+=.25){
    const w=reference.at(r);
    if(w<=0&&allenZero===0)allenZero=r;
    allenMin=Math.min(allenMin,w);
  }
  normalized.push({height,fraction:height/si.zi,baseline:pre,
    flightPeak:post.peak,flightMean:post.mean,flightZero:post.zero,flightMin:post.min,
    allenPeak:Math.max(...radii.map(reference.at))/si.wStar,allenZero,allenMin:allenMin/si.wStar,
    allenMean:2*radii.reduce((sum,r)=>sum+reference.at(r)*r*dr,0)/(reference.r2**2*si.wStar)});
}
process.stdout.write(JSON.stringify({modelComparisonOnly:true,wStar:si.wStar,zi:si.zi,normalized},null,2)+'\n');

import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
import assert from 'node:assert/strict';

const root=new URL('.',import.meta.url);
const protocolFile=new URL('observations-protocol.json',root);
const protocolBytes=readFileSync(protocolFile);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const protocol=JSON.parse(protocolBytes);
const frozenHash=readFileSync(new URL('PROTOCOL.sha256',root),'utf8').split('\n')
  .find(row=>row.endsWith('observations-protocol.json'))?.split(' ')[0];
assert.equal(sha(protocolBytes),frozenHash);
const [candidate,baseline,dataDir]=process.argv.slice(2);
const source=async path=>({
  ...await import(new URL('soaring-weather.js',pathToFileURL(path+'/'))),
  ...await import(new URL('atmosphere-profile.js',pathToFileURL(path+'/')))
});
assert.equal(readFileSync(join(candidate,'revision.txt'),'utf8').trim(),protocol.candidate);
assert.equal(readFileSync(join(baseline,'revision.txt'),'utf8').trim(),'8e87adfa0e40ea8f19263be15b5144ededce44d5');
const verify=(file,hash)=>{
  const path=join(dataDir,file);
  assert.equal(sha(readFileSync(path)),hash,file);
  return path;
};
verify('berg-2017.pdf',protocol.thermal.sha256);
const fieldArchive=verify('bolund_measurements.zip',protocol.ridge.measurementsSha256);
const terrainArchive=verify('bolund_orography.zip',protocol.ridge.orographySha256);

const mean=values=>values.reduce((sum,v)=>sum+v,0)/values.length;
const rmse=values=>Math.sqrt(mean(values.map(w=>w*w)));
const median=values=>{
  const sorted=[...values].sort((a,b)=>a-b), n=sorted.length;
  return (sorted[Math.floor((n-1)/2)]+sorted[Math.floor(n/2)])/2;
};
const steps=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const extract=(archive,name)=>execFileSync('unzip',['-p',archive,name],{encoding:'utf8',maxBuffer:16*1024*1024});
const grid=extract(terrainArchive,protocol.ridge.files[0]).trim().split(/\s+/);
assert.equal(grid.shift(),'DSAA');
const [nx,ny,xmin,xmax,ymin,ymax,lo,hi]=grid.splice(0,8).map(Number);
const heights=Float64Array.from(grid,Number);
assert.equal(nx*ny,heights.length);
const waterHeight=0.75;
function terrain(east,south){
  const north=-south;
  if(east<xmin||east>xmax||north<ymin||north>ymax)return waterHeight;
  const x=(east-xmin)*(nx-1)/(xmax-xmin), y=(north-ymin)*(ny-1)/(ymax-ymin);
  const gx=Math.min(nx-2,Math.floor(x)),gy=Math.min(ny-2,Math.floor(y));
  const u=x-gx, v=y-gy, j=gy*nx+gx;
  return (1-v)*((1-u)*heights[j]+u*heights[j+1])+v*((1-u)*heights[j+nx]+u*heights[j+nx+1]);
}
const decodeMasts=raw=>raw.trim().split(/\n/).slice(1).map(line=>{
  const [id,...values]=line.trim().split(/\s+/);
  const [,n,x,north,altitude,ground,ustar,,,,up]=values.map(Number);
  return {id,n,x,north,altitude,ground,ustar,up};
});
const observations=decodeMasts(extract(fieldArchive,protocol.ridge.files[1]));
const dispersion=new Map(decodeMasts(extract(fieldArchive,protocol.ridge.files[2])).map(row=>[row.id,row]));
const masts=observations.filter(r=>/^M[1-8]Z\d+S$/.test(r.id)&&r.n>=10&&r.x>=xmin&&r.x<=xmax
  &&r.north>=ymin&&r.north<=ymax&&r.altitude>terrain(r.x,-r.north));
assert(masts.length>0 && masts.every(r=>Number.isFinite(r.up)&&Number.isFinite(dispersion.get(r.id)?.up)));

// Shared imported flow interface, using the neutral inlet defined by WEMEP.
const uStar=.4, kappa=.4, roughness=.0003;
const U=h=>uStar/kappa*Math.log(Math.max(roughness,h)/roughness);
function ridge({createSoaringWeather,setImportedAtmosphere},clocked) {
  const forcing=[.1,1,2,5,10,15,25,50,100,250,500,1000].map(height=>({height,x:U(height),z:0}));
  const temperature=15;
  setImportedAtmosphere({temperature,dewPoint:5,lapse:.0065,inversion:1000,excess:0,
    windReference:forcing[0],windLayers:forcing});
  const f=createSoaringWeather({height:terrain,isWater:()=>true,clocked,mechanicalBoundary:clocked});
  f.configure({atmosphere:'imported',terrainFlow:false,windFrom:270,windMps:U(.1),ridge:1,cover:0,
    turbulence:0,sun:{x:0,y:-1,z:0}});
  const rows=masts.map(mast=>{
    const p={x:mast.x,z:-mast.north,y:mast.altitude};
    const air=f.sample(p,false);
    const sd=dispersion.get(mast.id).up;
    const predicted=air.ridge/uStar;
    return {...mast,demGround:terrain(p.x,p.z),modelAGL:air.agl,observedWOverUStar:mast.up,
      observedSDOverUStar:sd,predictedWOverUStar:predicted,predictedWindMps:[air.east,air.north,air.up],
      residual:predicted-mast.up,signResolved:Math.abs(mast.up)>2*sd,
      sameSign:Math.sign(predicted)===Math.sign(mast.up)};
  });
  const absResidual=rmse(rows.map(r=>r.residual)),rmsObservedSD=rmse(rows.map(r=>r.observedSDOverUStar));
  const signs=rows.filter(r=>r.signResolved);
  return {rows,rmseOverUStar:absResidual,biasOverUStar:mean(rows.map(r=>r.residual)),rmsObservedSD,
    rescaledRMSEMps:absResidual*uStar,rescaledBiasMps:mean(rows.map(r=>r.residual))*uStar,
    signsResolved:signs.length,signsMatch:signs.filter(r=>r.sameSign).length,
    pass:absResidual<=rmsObservedSD&&signs.every(r=>r.sameSign)};
}

const variance=s=>{
  const m=mean(s);
  return mean(s.map(w=>(w-m)**2));
};
function thermal({createSoaringWeather},clocked,depthMode) {
  const {levels,seeds,probeES}=protocol.thermal;
  const cases=[];
  for(const seed of seeds){
    const f=createSoaringWeather({height:()=>0,clocked,seed,mechanicalBoundary:clocked});
    f.configure({atmosphere:'blue',terrainFlow:true,windFrom:270,windMps:8,turbulence:0,ridge:1,cover:0,
      hourOfDay:14,sun:{x:0,y:1,z:0}});
    const depth=depthMode==='inversion'?f.thermalCeiling():f.atmosphere().top;
    const focus={x:0,y:depth*.35,z:0};
    const seconds=10, windowSize=1800/seconds, warmup=1800;
    const windows=steps(3,()=>probeES.map(()=>levels.map(()=>[])));
    for(let t=0;t<warmup+windows.length*1800;t+=seconds){
      f.setTime(t);
      if(clocked)f.advanceThermals(focus);
      else {
        // Match deployed clock and cloud preparation while leaving point
        // observations non-evolving. The baseline cloud path primes sources.
        f.cloudSources(focus,[]);
        f.sample(focus);
      }
      if(t<warmup)continue;
      const window=windows[Math.floor((t-warmup)/1800)];
      for(let c=0;c<probeES.length;c++){
        const [x,z]=probeES[c];
        for(let h=0;h<levels.length;h++){
          const y=levels[h]*depth;
          const value=mean([-10,0,10].map(d=>f.thermal({x,y:y+d,z},false)));
          window[c][h].push(value);
        }
      }
    }
    const profiles=windows.flatMap(window=>window.map(column=>column.map(s=>{
      assert.equal(s.length,windowSize);
      return variance(s);
    })));
    const medianProfile=levels.map((_,h)=>median(profiles.map(p=>p[h])));
    const peak=levels[medianProfile.indexOf(Math.max(...medianProfile))];
    cases.push({seed,depth,peak,medianProfile,profiles});
  }
  const combined=levels.map((level,h)=>({level,varianceM2S2:median(cases.flatMap(c=>c.profiles.map(p=>p[h])))}));
  const peak=combined.reduce((a,b)=>a.varianceM2S2>=b.varianceM2S2?a:b).level;
  const lower=combined.find(r=>r.level===.35).varianceM2S2,upper=combined.find(r=>r.level===.75).varianceM2S2;
  return {depthMode,peak,lower,upper,cases,combined,pass:peak>=.15&&peak<=.35&&lower>upper};
}
const c=await source(candidate), b=await source(baseline);
const output={candidate:protocol.candidate,protocolSha256:frozenHash,
  ridge:{baseline:ridge(b,false),candidate:ridge(c,true)},
  thermal:{baseline:thermal(b,false,'inversion'),candidate:thermal(c,true,'inversion'),
    candidateSensitivity:thermal(c,true,'buoyancy ceiling')}};
process.stdout.write(JSON.stringify(output,null,2)+'\n');

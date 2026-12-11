// Mean untonemapped BRDF, flat water, no terrain/cloud occlusion. Angles are
// observer depression below the horizon and azimuth offset from the sun.
import {solarDirection} from './geography.js';
import {sunSlopeVariance,gaussianLambda} from './sun-physics.js';
export function streakRadiance(hour,betaDeg,offsetDeg,windKnots=7){
 const light=solarDirection(hour),az=Math.atan2(light[0],light[2]),b=betaDeg*Math.PI/180,p=az+offsetDeg*Math.PI/180;
 const view=[-Math.sin(p)*Math.cos(b),Math.sin(b),-Math.cos(p)*Math.cos(b)],h=light.map((l,i)=>l+view[i]),len=Math.hypot(...h);h.forEach((v,i)=>h[i]=v/len);
 const a=80*Math.PI/180,along=[Math.sin(a),0,-Math.cos(a)],across=[along[2],0,-along[0]],dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
 const {along:sx,cross:sy}=sunSlopeVariance(windKnots*.514444),x=dot(h,along)/h[1],y=dot(h,across)/h[1],nv=Math.max(.001,view[1]),nl=light[1];
 const d=Math.exp(-.5*(x*x/sx+y*y/sy))/(2*Math.PI*Math.sqrt(sx*sy)*h[1]**4),directionalVariance=v=>{const a=dot(v,along),b=dot(v,across);return (a*a*sx+b*b*sy)/Math.max(1e-10,a*a+b*b);},mask=1/(1+gaussianLambda(nv,directionalVariance(view))+gaussianLambda(nl,directionalVariance(light)));
 const f=.02037+.97963*(1-dot(view,h))**5;
 return d*f*mask/(4*nv);
}
export function analyzeStreak(hour,heightM=150){
 const elevationDeg=Math.asin(solarDirection(hour)[1])*180/Math.PI;
 let peak=0,betaPeak=0;for(let b=.1;b<89;b+=.025){const r=streakRadiance(hour,b,0);if(r>peak){peak=r;betaPeak=b;}}
 const longitudinal=[];for(let b=.1;b<89;b+=.025)if(streakRadiance(hour,b,0)>=peak*.5)longitudinal.push(b);
 const cross=[];for(let p=-89;p<89;p+=.025)if(streakRadiance(hour,betaPeak,p)>=peak*.5)cross.push(p);
 const range=heightM/Math.tan(betaPeak*Math.PI/180);
 const section=[];for(const beta of [elevationDeg,5,25,45]){const centre=streakRadiance(hour,beta,0),angles=[];for(let p=-89;p<89;p+=.025)if(streakRadiance(hour,beta,p)>=centre*.5)angles.push(p);section.push({depressionDeg:beta,centreRadiance:centre,azimuthWidthDeg:angles.at(-1)-angles[0],widthM:heightM/Math.tan(beta*Math.PI/180)*(Math.tan(angles.at(-1)*Math.PI/180)-Math.tan(angles[0]*Math.PI/180))});}
 return {sections:section,hour,elevationDeg,heightM,flatMirrorRangeM:heightM/Math.tan(elevationDeg*Math.PI/180),peakDepressionDeg:betaPeak,peakRadiance:peak,halfMaximumDepressionDeg:[longitudinal[0],longitudinal.at(-1)],halfMaximumAzimuthDeg:[cross[0],cross.at(-1)],crossWidthAtPeakM:range*(Math.tan(cross.at(-1)*Math.PI/180)-Math.tan(cross[0]*Math.PI/180)),edgeToCentreAt30Deg:streakRadiance(hour,betaPeak,30)/peak};
}
if(process.argv[1]?.endsWith('sun-streak-analysis.mjs'))console.log(JSON.stringify({windKnots:7,windFromDeg:260,assumptions:'Flat mean water, linear radiance before tone mapping; no shoreline or cloud shadow. Screen appearance depends on camera and exposure.',low:analyzeStreak(20.5),summer:analyzeStreak(14)},null,2));

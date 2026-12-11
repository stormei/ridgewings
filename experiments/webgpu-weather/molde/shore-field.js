// Estimated coastal shelf from the existing coastline and adjacent land relief.
// This is not bathymetry. Build once at load; no per-frame distance searches.
export function buildShallowField(mask,maskWidth,maskHeight,width,height,bounds,landHeight){
 const count=width*height,dx=(bounds.maxX-bounds.minX)/width,dz=(bounds.maxZ-bounds.minZ)/height;
 const diagonal=Math.hypot(dx,dz),distance=new Float32Array(count).fill(250),nearest=new Int32Array(count).fill(-1);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const mx=Math.min(maskWidth-1,Math.floor((x+.5)*maskWidth/width)),my=Math.min(maskHeight-1,Math.floor((y+.5)*maskHeight/height)),i=y*width+x;
  if(mask[my*maskWidth+mx]<128){distance[i]=0;nearest[i]=i;}
 }
 const visit=(i,j)=>{const source=nearest[j];if(source<0||distance[i]===0)return;
  const vx=(i%width-source%width)*dx,vz=(Math.floor(i/width)-Math.floor(source/width))*dz;
  const candidate=Math.hypot(vx,vz);if(candidate<distance[i]){distance[i]=candidate;nearest[i]=source;}};
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const i=y*width+x;if(x)visit(i,i-1,dx);if(y){visit(i,i-width,dz);if(x)visit(i,i-width-1,diagonal);if(x+1<width)visit(i,i-width+1,diagonal);}
 }
 for(let y=height-1;y>=0;y--)for(let x=width-1;x>=0;x--){
  const i=y*width+x;if(x+1<width)visit(i,i+1,dx);if(y+1<height){visit(i,i+width,dz);if(x)visit(i,i+width-1,diagonal);if(x+1<width)visit(i,i+width+1,diagonal);}
 }
 const data=new Uint8Array(count),grades=new Map();
 for(let i=0;i<count;i++){
  if(distance[i]===0){data[i]=0;continue;}
  const source=nearest[i];let depth=64;
  if(source>=0&&distance[i]<250){
   let grade=grades.get(source);
   if(grade===undefined){
    const x=source%width,y=Math.floor(source/width),wx=bounds.minX+(x+.5)*dx,wz=bounds.minZ+(y+.5)*dz;
    // Low coasts receive a narrow shelf; steep adjacent land darkens quickly.
    // Varying the grade prevents an identical turquoise outline everywhere.
    const relief=Math.max(0,landHeight(wx,wz));grade=Math.max(.15,Math.min(1.2,.15+relief/24));grades.set(source,grade);
   }
   depth=Math.min(64,distance[i]*grade);
  }
  data[i]=Math.round(depth/64*255);
 }
 // Smooth nearest-coast grade changes before upload, avoiding angular Voronoi
 // boundaries around small islands. Keep land fixed and offshore constants.
 const horizontal=new Float32Array(count),filtered=new Uint8Array(count),kernel=[1,4,6,4,1];
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  let sum=0;for(let k=-2;k<=2;k++)sum+=data[y*width+Math.max(0,Math.min(width-1,x+k))]*kernel[k+2];
  horizontal[y*width+x]=sum/16;
 }
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const i=y*width+x;if(distance[i]===0)continue;
  let sum=0;for(let k=-2;k<=2;k++)sum+=horizontal[Math.max(0,Math.min(height-1,y+k))*width+x]*kernel[k+2];
  filtered[i]=Math.round(sum/16);
 }
 return {data:filtered,width,height};
}

export function applyShallowOptics(shader,texture){
 shader.uniforms.summerShallows={value:texture};
 shader.uniforms.fjordSunSpread={value:.18};
 shader.fragmentShader='uniform sampler2D summerShallows;\n'+shader.fragmentShader;
 const anchor=' vec2 rwUv=fjordProjected.xy/max(fjordProjected.w,.00001);';
 if(!shader.fragmentShader.includes(anchor))throw Error('Shallow water body shader anchor missing');
 shader.fragmentShader=shader.fragmentShader.replace(anchor,`
 // Deep water is unchanged; only estimated depths below 18 m reveal the bed.
 float summerDepth=texture2D(summerShallows,fjordUv).r*64.;
 float summerShelf=1.-smoothstep(8.,18.,summerDepth);
 float summerBedPatch=fjordNoise(fjordWorld.xz*.035);
 vec3 summerRock=vec3(.045,.080,.055);
 vec3 summerSand=vec3(.20,.19,.115);
 vec3 summerBed=mix(summerRock,summerSand,smoothstep(.58,.85,summerBedPatch));
 float summerPath=summerDepth*(1./max(.2,rwCos)+1./max(.25,rwSunDirection.y));
 vec3 summerTransmission=exp(-rwExtinction*summerPath);
 vec3 summerScatter=totalDiffuse*(rwScattering/rwExtinction)*(1.-exp(-rwExtinction*summerDepth));
 vec3 summerBottom=totalDiffuse*summerBed*summerTransmission+summerScatter;
 rwBody=mix(rwBody,summerBottom,summerShelf);
 `+anchor);
}

import * as THREE from 'three';
// Original tileable crown relief, used only in mapped woodland beyond walking
// distance. This is a material approximation, not an individual tree survey.
export function createCanopyPixels(size=512,cells=16,span=96){
 const heights=new Float32Array(size*size),out=new Uint8Array(size*size*4),crowns=[];
 let seed=73129;const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 for(let i=0;i<cells*cells;i++){
  const crown={x:.18+rand()*.64,z:.18+rand()*.64,r:2.9+rand()*1.1,h:3+rand()*3,boughs:[]};
  const rotation=rand()*Math.PI*2;
  for(let j=0;j<4;j++){
   const angle=rotation+j*Math.PI*.5+rand()*.5,reach=.33+rand()*.26;
   crown.boughs.push({x:Math.cos(angle)*reach,z:Math.sin(angle)*reach,h:.44+rand()*.3});
  }
  crowns.push(crown);
 }
 const wrap=(v,n)=>(v%n+n)%n,cell=span/cells,step=span/size;
 for(let z=0;z<size;z++)for(let x=0;x<size;x++){
  const wx=x*step,wz=z*step,cx=Math.floor(wx/cell),cz=Math.floor(wz/cell);let h=0;
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
   const a=crowns[wrap(cz+j,cells)*cells+wrap(cx+i,cells)];
   const dx=wx-(cx+i+a.x)*cell,dz=wz-(cz+j+a.z)*cell,t=Math.max(0,1-(dx*dx+dz*dz)/(a.r*a.r));
   if(!t)continue;
   const nx=dx/a.r,nz=dz/a.r;
   let relief=t*t;
   for(const b of a.boughs){
    const bx=nx-b.x,bz=nz-b.z,lobe=Math.max(0,1-2.8*(bx*bx+bz*bz));
    relief=Math.max(relief,b.h*lobe*lobe);
   }
   h=Math.max(h,relief*a.h);
  }
  heights[z*size+x]=h;
 }
 for(let z=0;z<size;z++)for(let x=0;x<size;x++){
  const dx=(heights[z*size+wrap(x+1,size)]-heights[z*size+wrap(x-1,size)])/(2*step),dz=(heights[wrap(z+1,size)*size+x]-heights[wrap(z-1,size)*size+x])/(2*step),l=Math.hypot(dx,dz,1),o=(z*size+x)*4;
  out[o]=Math.round((.5-dx/l*.5)*255);out[o+1]=Math.round((.5-dz/l*.5)*255);out[o+2]=Math.round((.5+.5/l)*255);out[o+3]=Math.round((.64+.36*Math.min(1,heights[z*size+x]/4))*255);
 }
 return out;
}
export function createBjorliCanopySurface(){
 const texture=new THREE.DataTexture(createCanopyPixels(),512,512);texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.generateMipmaps=true;texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;texture.anisotropy=4;texture.needsUpdate=true;return texture;
}

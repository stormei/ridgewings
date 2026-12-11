import * as THREE from 'three/webgpu';
export function shorelineDistanceTexture(polygons){
  if(!polygons?.length){const texture=new THREE.DataTexture(new Uint8Array([255]),1,1,THREE.RedFormat);texture.needsUpdate=true;return{texture,bounds:new THREE.Vector4(-1e6,-1e6,1e6,1e6)}}
  const points=polygons.flatMap(polygon=>polygon.outer),xs=points.map(point=>point[0]),zs=points.map(point=>point[1]),minX=Math.min(...xs)-32,maxX=Math.max(...xs)+32,minZ=Math.min(...zs)-32,maxZ=Math.max(...zs)+32,spanX=maxX-minX,spanZ=maxZ-minZ;
  // Match Molde's ~4 m mask cells instead of stretching 1024 pixels over a lake.
  const cellSize=Math.max(4,spanX/8191,spanZ/8191),width=Math.max(64,Math.ceil(spanX/cellSize)+1),height=Math.max(64,Math.ceil(spanZ/cellSize)+1),canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  const context=canvas.getContext('2d'),toPixel=([x,z])=>[(x-minX)/spanX*(width-1),(maxZ-z)/spanZ*(height-1)];context.fillStyle='#fff';context.beginPath();
  for(const polygon of polygons){for(const ring of[polygon.outer,...polygon.holes]){const first=toPixel(ring[0]);context.moveTo(first[0],first[1]);for(let i=1;i<ring.length;i++){const point=toPixel(ring[i]);context.lineTo(point[0],point[1])}context.closePath()}}
  context.fill('evenodd');const mask=context.getImageData(0,0,width,height).data,distance=new Float32Array(width*height),diagonal=Math.SQRT2;
  for(let i=0;i<distance.length;i++)distance[i]=mask[i*4]>127?1e6:0;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){const i=y*width+x;if(!distance[i])continue;let value=distance[i];if(x)value=Math.min(value,distance[i-1]+1);if(y)value=Math.min(value,distance[i-width]+1);if(x&&y)value=Math.min(value,distance[i-width-1]+diagonal);if(x<width-1&&y)value=Math.min(value,distance[i-width+1]+diagonal);distance[i]=value}
  for(let y=height-1;y>=0;y--)for(let x=width-1;x>=0;x--){const i=y*width+x;if(!distance[i])continue;let value=distance[i];if(x<width-1)value=Math.min(value,distance[i+1]+1);if(y<height-1)value=Math.min(value,distance[i+width]+1);if(x<width-1&&y<height-1)value=Math.min(value,distance[i+width+1]+diagonal);if(x&&y<height-1)value=Math.min(value,distance[i+width-1]+diagonal);distance[i]=value}
  const metersPerPixel=(spanX/width+spanZ/height)*.5,data=new Uint8Array(width*height);for(let i=0;i<data.length;i++)data[i]=Math.round(Math.min(distance[i]*metersPerPixel/420,1)*255);
  const texture=new THREE.DataTexture(data,width,height,THREE.RedFormat);texture.minFilter=texture.magFilter=THREE.LinearFilter;texture.wrapS=texture.wrapT=THREE.ClampToEdgeWrapping;texture.needsUpdate=true;return{texture,bounds:new THREE.Vector4(minX,minZ,maxX,maxZ)};
}

import {Shape,Path,ShapeGeometry,Vector2,DataTexture,RedFormat,LinearFilter,ClampToEdgeWrapping} from 'three/webgpu';
export function createLakeSurface(polygons,edgeBounds){
 // The shared shoreline helper returns min/max coordinates, not x/y spans.
 const bounds={minX:edgeBounds.x,minZ:edgeBounds.y,maxX:edgeBounds.z,maxZ:edgeBounds.w};
 const shapes=polygons.map(polygon=>{const shape=new Shape(polygon.outer.map(([x,z])=>new Vector2(x,-z)));shape.holes=(polygon.holes||[]).map(ring=>new Path(ring.map(([x,z])=>new Vector2(x,-z))));return shape;});
 const geometry=new ShapeGeometry(shapes),position=geometry.attributes.position,uv=geometry.attributes.uv;
 // ShapeGeometry's default UVs are raw metres. The north/south flip in the
 // water vertex shader then aligns this normalized UV with the shoreline map.
 for(let i=0;i<position.count;i++)uv.setXY(i,(position.getX(i)-bounds.minX)/(bounds.maxX-bounds.minX),(-position.getY(i)-bounds.minZ)/(bounds.maxZ-bounds.minZ));
 uv.needsUpdate=true;return {bounds,geometry};
}

export function waterShorelineTexture(source){
 const {width,height,data}=source.image,flipped=new Uint8Array(data.length);
 for(let row=0;row<height;row++)flipped.set(data.subarray((height-1-row)*width,(height-row)*width),row*width);
 const texture=new DataTexture(flipped,width,height,RedFormat);texture.minFilter=texture.magFilter=LinearFilter;texture.wrapS=texture.wrapT=ClampToEdgeWrapping;texture.needsUpdate=true;return texture;
}

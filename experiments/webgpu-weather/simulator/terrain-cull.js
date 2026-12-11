const boundsCache=new WeakMap();
// The terrain shader discards this strict rectangle in component-local XZ.
// Skip a complete tile only when its entire vertex bounds lie inside it.
export function fullyClippedTerrain(geometry,material){
 const min=material.userData?.clipMin,max=material.userData?.clipMax,port=material.userData?.shaderPort;
 if(!min||!max||!port||port.raw||!port.code?.includes('terrainClipMin')||!port.vertexCode?.includes('vTerrainClipPosition=position.xz'))return false;
 const position=geometry.attributes.position;if(!position)return false;
 let cached=boundsCache.get(geometry);
 if(!cached||cached.position!==position||cached.version!==position.version){geometry.computeBoundingBox();cached={position,version:position.version,bounds:geometry.boundingBox.clone()};boundsCache.set(geometry,cached);}
 const box=cached.bounds;
 return box.min.x>min.x&&box.max.x<max.x&&box.min.z>min.y&&box.max.z<max.y;
}

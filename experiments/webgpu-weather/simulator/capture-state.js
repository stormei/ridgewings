// Generate a cube's complete mip chain once, after every face is valid.
// This is the same publication boundary used by Three's CubeCamera.
export function captureCubeFaces(texture,renderFace){
 const generate=texture.generateMipmaps;texture.generateMipmaps=false;
 try{for(let face=0;face<6;face++){if(face===5)texture.generateMipmaps=generate;renderFace(face);}texture.needsPMREMUpdate=true;}
 finally{texture.generateMipmaps=generate;}
}
// Probe views reuse completed world shadows, as the production WebGL probe
// does. Leave uninitialized maps eligible for their first render.
export function freezeCompletedShadows(scene){
 const saved=new Map();scene.traverse(object=>{const shadow=object.isLight&&object.castShadow&&object.shadow;if(!shadow?.map||saved.has(shadow))return;saved.set(shadow,{autoUpdate:shadow.autoUpdate,needsUpdate:shadow.needsUpdate});shadow.autoUpdate=false;shadow.needsUpdate=false;});
 return ()=>{for(const [shadow,state] of saved)Object.assign(shadow,state);};
}

// r184 RenderTarget.setSize updates image.width, while cube allocation reads
// images[0].width. Keep every face descriptor synchronized with the target.
export function resizeCubeTarget(target,size){
 if(target.width===size&&target.texture.images.every(image=>image.width===size&&image.height===size))return;
 target.setSize(size,size);for(const image of target.texture.images){image.width=size;image.height=size;}target.texture.needsUpdate=true;
}

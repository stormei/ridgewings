// Aircraft-fixed canopy illumination. Keep indirect fill small enough that
// the shadowed directional lobe describes the instrument housings and knobs.
export function as33MePanelLighting(cockpit,base){
 return cockpit?{...base,fill:.045,bounce:.035,ambient:.095,diffuse:.075,sky:2.65,canopyBounce:.12}:base;
}

export function configureAS33MePanelShadow(light){
 light.shadow.mapSize.set(2048,2048);
 Object.assign(light.shadow.camera,{left:-.62,right:.62,top:.62,bottom:-.62,near:6.6,far:9.4});
 light.shadow.camera.updateProjectionMatrix();
 light.shadow.bias=-.000008;
 light.shadow.normalBias=.00010;
 light.shadow.radius=1.5;
 light.shadow.intensity=.92;
}

import {Color,DoubleSide,Float32BufferAttribute,MeshBasicMaterial,PerspectiveCamera,Vector3,WebGLRenderTarget} from 'three';

// Small motor observation mirror. Render the aircraft layer only, with a near
// plane beyond the cockpit. Reuse the flight sky cube behind the mast.
export function motorMirror(model,face,reflection){
 const target=new WebGLRenderTarget(144,208);
 const cam=new PerspectiveCamera(48,144/208,1.03,10);
 const geometry=face.geometry=face.geometry.clone();
 const pos=geometry.getAttribute('position'),uv=[];
 geometry.computeBoundingBox();
 const box=geometry.boundingBox,size=box.getSize(new Vector3());
 for(let i=0;i<pos.count;i++)uv.push((pos.getX(i)-box.min.x)/size.x,(pos.getY(i)-box.min.y)/size.y);
 geometry.setAttribute('uv',new Float32BufferAttribute(uv,2));
 face.material=new MeshBasicMaterial({map:target.texture,side:DoubleSide,color:0xe8edf0});
 const aim=new Vector3(),sky=reflection?.isCubeTexture?reflection:new Color(0xa1c1d4);
 let next=0;
 function update(renderer,scene,now){
  if(now<next)return;
  next=now+100;
  const previous=renderer.getRenderTarget(),background=scene.background,shadows=renderer.shadowMap.autoUpdate,auto=renderer.autoClear;
  model.localToWorld(cam.position.set(-.215,.65,-.99));
  model.localToWorld(aim.set(0,1.15,-2.78));
  cam.up.set(0,1,0).transformDirection(model.matrixWorld);
  cam.lookAt(aim);cam.layers.mask=face.layers.mask;
  face.visible=false;scene.background=sky;renderer.shadowMap.autoUpdate=false;renderer.autoClear=true;
  try{renderer.setRenderTarget(target);renderer.render(scene,cam);}
  finally{
   renderer.setRenderTarget(previous);scene.background=background;
   renderer.autoClear=auto;renderer.shadowMap.autoUpdate=shadows;face.visible=true;
  }
 }
 return {update,dispose:()=>target.dispose()};
}

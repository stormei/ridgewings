import {createSunGlare} from '../../../src/rendering/clouds/sun-glare.js';
import {portRawMaterial} from './shader-port.js';
import * as T from 'three/webgpu';
import {pass,texture,vec4,min,uniform,perspectiveDepthToViewZ,viewZToPerspectiveDepth} from 'three/tsl';

// Keep glass out of the opaque aircraft capture. The original 4 mm acrylic
// shader samples this HDR colour/depth pair, then composites once before AgX.
export function createCanopyCompositor(renderer,scene,camera,worldCamera,opaqueColour,worldDepth,foregroundPass,sunDirection){
 const size=new T.Vector2(1,1),target=new T.RenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:true});target.depthTexture=new T.DepthTexture(1,1,T.UnsignedIntType);
 const worldZ=perspectiveDepthToViewZ(worldDepth,uniform(worldCamera.near),uniform(worldCamera.far));
 const worldInAircraftDepth=viewZToPerspectiveDepth(worldZ,uniform(camera.near),uniform(camera.far));
 const opaqueDepth=min(foregroundPass.getTextureNode('depth'),worldInAircraftDepth);
 const material=new T.NodeMaterial();material.fragmentNode=vec4(opaqueColour,1);material.depthNode=opaqueDepth;material.depthFunc=T.AlwaysDepth;material.toneMapped=false;const quad=new T.QuadMesh(material);
 const glassCamera=new T.PerspectiveCamera();glassCamera.layers.set(2);const glassPass=pass(scene,glassCamera,{samples:4}),glass=glassPass.getTextureNode('output');
 const combined=texture(target.texture).rgb.mul(glass.a.oneMinus()).add(glass.rgb);
 const postTarget=new T.RenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false}),postMaterial=new T.NodeMaterial(),postQuad=new T.QuadMesh(postMaterial);postMaterial.fragmentNode=vec4(combined,1);postMaterial.toneMapped=false;
 const glare=createSunGlare();glare.outputUniforms.tScene.value=postTarget.texture;
 const output=portRawMaterial(new T.ShaderMaterial({uniforms:glare.outputUniforms,vertexShader:'varying vec2 vUv;void main(){vUv=vec2(uv.x,1.-uv.y);gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:glare.fragmentShader,toneMapped:false,depthTest:false,depthWrite:false}));
 const pipeline=new T.RenderPipeline(renderer,output.fragmentNode);
 return {transmission:{color:target.texture,depth:target.depthTexture,size},pipeline:{render(){renderer.getDrawingBufferSize(size);target.setSize(size.x,size.y);postTarget.setSize(size.x,size.y);glassCamera.copy(camera,false);glassCamera.layers.set(2);const previous=renderer.getRenderTarget();try{renderer.setRenderTarget(target);quad.render(renderer);renderer.setRenderTarget(postTarget);postQuad.render(renderer);}finally{renderer.setRenderTarget(previous);}glare.update(renderer,postTarget.texture,worldCamera,sunDirection);pipeline.render();}},dispose(){pipeline.dispose();material.dispose();target.dispose();postTarget.dispose();postMaterial.dispose();output.dispose();glare.dispose();}};
}

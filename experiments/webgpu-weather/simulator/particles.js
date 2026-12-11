import * as T from 'three/webgpu';
import * as N from 'three/tsl';

// WebGPU point primitives have a fixed one-pixel size. Expand the original
// particle buffers into one instanced quad batch, keeping their CPU simulation.
export function expandParticles(object,port){
 if(!object.isPoints)return;
 const sourceGeometry=object.geometry,sourceMaterial=object.material;
 const geometry=new T.InstancedBufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));
 geometry.setAttribute('uv',new T.Float32BufferAttribute([0,0,1,0,1,1,0,1],2));geometry.setIndex([0,1,2,0,2,3]);
 const attributes=[];
 for(const [key,source] of Object.entries(sourceGeometry.attributes)){
  const attribute=new T.InstancedBufferAttribute(source.array,source.itemSize,source.normalized).setUsage(source.usage);
  geometry.setAttribute(key==='position'?'particlePosition':key,attribute);attributes.push({source,attribute,version:-1});
 }
 let material;
 if(sourceMaterial.isShaderMaterial){sourceMaterial.fragmentShader=sourceMaterial.fragmentShader.replace(/#include <(?:colorspace_fragment|colorspace_pars_fragment|tonemapping_fragment|tonemapping_pars_fragment)>/g,'');sourceMaterial.userData.webgpuParticle=true;material=port.material(sourceMaterial);material.uniforms=sourceMaterial.uniforms;}
 else{
  material=new T.MeshBasicNodeMaterial();for(const key of ['name','transparent','opacity','depthWrite','depthTest','blending','toneMapped','color','map','alphaMap'])if(sourceMaterial[key]!==undefined)material[key]=sourceMaterial[key];
  const point=N.modelViewMatrix.mul(N.vec4(N.attribute('particlePosition','vec3'),1)),clip=N.cameraProjectionMatrix.mul(point);
  const size=N.reference('size','float',sourceMaterial).mul(N.screenDPR).mul(sourceMaterial.sizeAttenuation?N.viewportSize.y.div(2).div(point.z.negate().max(.001)):1);
  material.vertexNode=N.vec4(clip.xy.add(N.positionGeometry.xy.mul(size).div(N.viewportSize).mul(clip.w)),clip.zw);
  if(sourceMaterial.vertexColors)material.colorNode=N.attribute('color','vec3').mul(N.uniform(sourceMaterial.color));
 }
 object.isPoints=false;object.isMesh=true;object.type='Mesh';object.geometry=geometry;object.material=material;object.frustumCulled=false;
 object.updateMorphTargets=T.Mesh.prototype.updateMorphTargets;
 const before=object.onBeforeRender;
 object.onBeforeRender=function(...args){
  before.apply(this,args);
  geometry.instanceCount=Math.min(sourceGeometry.attributes.position.count-sourceGeometry.drawRange.start,sourceGeometry.drawRange.count);
  for(const pair of attributes)if(pair.source.version!==pair.version){pair.attribute.needsUpdate=true;pair.version=pair.source.version;}
 };
 object.userData.webgpuParticles={sourceGeometry,sourceMaterial,geometry};
}

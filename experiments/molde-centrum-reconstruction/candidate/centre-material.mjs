import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import location from './storgata-model.json' with {type:'json'};
import bounds from './centre-atlas-bounds.json' with {type:'json'};

export async function createCentrumMaterial(scene){
 let landmark;
 try{
  const result=await new GLTFLoader().loadAsync('/centrum-materials/storgata-33.glb');
  landmark=result.scene;
  landmark.position.set(location.x,location.worldY,location.z);
  landmark.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
  scene.add(landmark);
 }catch(error){
  console.warn('Storgata 33 preview unavailable, retaining the baseline building',error);
 }
 const loader=new THREE.TextureLoader();
 const atlas=loader.load('/centrum-materials/colour.png');
 atlas.colorSpace=THREE.SRGBColorSpace;
 atlas.anisotropy=4;
 atlas.premultiplyAlpha=true;
 const mapBounds=new THREE.Vector4(...bounds);
 return {
  landmarkId:landmark?location.id:undefined,
  apply(shader){
   shader.uniforms.centrumAtlas={value:atlas};
   shader.uniforms.centrumBounds={value:mapBounds};
   shader.fragmentShader='uniform sampler2D centrumAtlas;\nuniform vec4 centrumBounds;\n'+shader.fragmentShader;
   shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
    vec2 centrumXZ=vTerrainWorldPosition.xz;
    vec2 centrumUV=(centrumXZ-centrumBounds.xy)/centrumBounds.zw;
    float centrumMask=0.0;
    if(all(greaterThanEqual(centrumUV,vec2(0.0)))&&all(lessThanEqual(centrumUV,vec2(1.0)))){
      vec4 layer=texture2D(centrumAtlas,centrumUV);
      centrumMask=layer.a;
      vec3 flatColour=layer.rgb/max(layer.a,.01);
      float paved=smoothstep(.28,.31,flatColour.r)*(1.0-smoothstep(.38,.41,flatColour.r));
      float patternRow=floor(centrumXZ.y/.30);
      vec2 tile=vec2(centrumXZ.x/.60+mod(patternRow,2.0)*.5,centrumXZ.y/.30);
      vec2 gap=min(fract(tile),1.0-fract(tile));
      vec2 aa=min(vec2(.46),max(fwidth(tile),vec2(.003)));
      float joint=max(1.0-smoothstep(.017,.017+aa.x,gap.x),
                      1.0-smoothstep(.024,.024+aa.y,gap.y));
      float stone=.93+.14*fract(sin(dot(floor(tile),vec2(83.23,79.41)))*24817.51);
      float scale=1.0-smoothstep(.025,.14,length(fwidth(centrumXZ)));
      float aggregate=fract(sin(dot(floor(centrumXZ*48.0),vec2(79.11,45.32)))*34512.7);
      float materialDetail=mix(.99+scale*(aggregate-.5)*.10,stone*(1.0-.24*joint),paved);
      vec3 physicalColour=flatColour*materialDetail;
      diffuseColor.rgb=mix(diffuseColor.rgb,physicalColour,centrumMask);
    }`);
   shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
    #ifdef USE_MAP
    #ifndef USE_EMISSIVEMAP
    totalEmissiveRadiance*=texture2D(map,vMapUv).rgb;
    #endif
    #endif
    totalEmissiveRadiance*=1.0-.95*centrumMask;`);
  },
  dispose(){
   if(landmark){
    landmark.removeFromParent();
    landmark.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose();}});
   }
   atlas.dispose();
  }
 };
}

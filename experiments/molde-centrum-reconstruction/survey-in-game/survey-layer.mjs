import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createCentrumMaterial} from './centre-material.mjs';
import frontages from './survey-frontages.json' with {type:'json'};
import survey from './survey-ground.json' with {type:'json'};

const assets='/centrum-survey-game/';

export async function createSurveyLayer(scene,canvas,{showFrontages=true,groundSurvey=null}={}){
  let ground = groundSurvey ?? survey;
  let atlas;
  try{
    if(groundSurvey){
      atlas=await new THREE.TextureLoader().loadAsync(groundSurvey.atlasPath).catch(error=>{
        console.warn('Expanded Molde ground texture unavailable, using the centre survey',error);
        ground=survey;
        return null;
      });
    }
    atlas??=await new THREE.TextureLoader().loadAsync(assets+'survey-ground.webp');
  }catch(error){
    console.warn('Survey ground unavailable, using the previous Molde preview',error);
    canvas.dataset.moldeSurvey='fallback';
    return createCentrumMaterial(scene);
  }
  atlas.colorSpace=THREE.SRGBColorSpace;
  atlas.anisotropy=4;
  const bounds=new THREE.Vector4(...ground.worldBounds);
  const models=new Map();
  const loader=new GLTFLoader();
  const placements=[
    [frontages.storgata,showFrontages?'storgata-33-frontage.glb':'storgata-33-baseline.glb'],
    ...(showFrontages?[[frontages.mace,'mace-frontage.glb']]:[]),
  ];
  await Promise.all(placements.map(async([placement,file])=>{
    try{
      const {scene:model}=await loader.loadAsync(assets+file);
      model.position.set(placement.x,placement.worldY,placement.z);
      model.traverse(mesh=>{
        if(mesh.isMesh){
          mesh.castShadow=true;
          mesh.receiveShadow=true;
        }
      });
      scene.add(model);
      models.set(placement.id,model);
    }catch(error){
      console.warn(`Molde model ${file} unavailable, using its stock building`,error);
    }
  }));
  const expanded=groundSurvey!==null&&ground===groundSurvey;
  canvas.dataset.moldeSurvey=expanded?'expanded-ground':'ground';
  canvas.dataset.moldeFrontages=showFrontages?[...models.keys()].sort().join(','):'off';

  return {
    launch:expanded?ground.launch:null,
    landmarkIds:[...models.keys()],
    apply(shader){
      shader.uniforms.surveyAtlas={value:atlas};
      shader.uniforms.surveyBounds={value:bounds};
      shader.fragmentShader='uniform sampler2D surveyAtlas;\nuniform vec4 surveyBounds;\n'+shader.fragmentShader;
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
        vec2 surveyUV=(vTerrainWorldPosition.xz-surveyBounds.xy)/surveyBounds.zw;
        float surveyMask=0.0;
        if(all(greaterThanEqual(surveyUV,vec2(0.0)))&&all(lessThanEqual(surveyUV,vec2(1.0)))){
          vec4 surveyColour=texture2D(surveyAtlas,vec2(surveyUV.x,1.0-surveyUV.y));
          surveyMask=surveyColour.a;
          diffuseColor.rgb=mix(diffuseColor.rgb,surveyColour.rgb,surveyMask);
        }`);
      // Use the same sampler allocation as the previous experimental atlas.
      // Let the terrain's existing lighting act on the survey colours.
      shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
        #ifdef USE_MAP
        #ifndef USE_EMISSIVEMAP
        totalEmissiveRadiance*=texture2D(map,vMapUv).rgb;
        #endif
        #endif
        totalEmissiveRadiance*=1.0-.95*surveyMask;`);
    },
    dispose(){
      atlas.dispose();
      const geometries=new Set(),materials=new Set(),textures=new Set();
      for(const model of models.values()){
        model.removeFromParent();
        model.traverse(mesh=>{
          if(!mesh.isMesh)return;
          geometries.add(mesh.geometry);
          for(const material of [].concat(mesh.material)){
            materials.add(material);
            for(const value of Object.values(material))if(value?.isTexture)textures.add(value);
          }
        });
      }
      for(const resource of [...geometries,...materials,...textures])resource.dispose();
    },
  };
}

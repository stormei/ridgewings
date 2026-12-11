import {uniform} from 'three/tsl';
import * as T from 'three/webgpu';
import {assignUniform} from '../calibration.js';
import calibration from './weather-reference/calibration.json';
import weatherUrl from './weather-reference/weather.bin?url';
import shapeUrl from './weather-reference/shape.bin?url';
import detailUrl from './weather-reference/detail.bin?url';
import turbulenceUrl from './weather-reference/turbulence.bin?url';
export {calibration};
export async function loadReferenceWeather(){
 const urls={weather:weatherUrl,shape:shapeUrl,detail:detailUrl,turbulence:turbulenceUrl};
 return Object.fromEntries(await Promise.all(Object.entries(urls).map(async([name,url])=>{
  const {width,height,depth,channels}=calibration.textures[name],data=new Uint8Array(await(await fetch(url)).arrayBuffer()),format=channels===1?T.RedFormat:T.RGBAFormat;
  const texture=depth>1?new T.Data3DTexture(data,width,height,depth):new T.DataTexture(data,width,height);texture.format=format;texture.type=T.UnsignedByteType;texture.wrapS=texture.wrapT=texture.wrapR=T.RepeatWrapping;texture.minFilter=depth>1?T.LinearFilter:T.LinearMipmapLinearFilter;texture.magFilter=T.LinearFilter;texture.generateMipmaps=depth===1;texture.needsUpdate=true;return [name,texture];
 })));
}
export function matchWeatherParameters(cloud){
 cloud.parameterUniforms.flightWeather=uniform(1);cloud.parameterUniforms.flightCoverage=uniform(new T.Vector4(calibration.coverage,calibration.coverage,0,0));cloud.parameterUniforms.flightHorizon=uniform(new T.Color().fromArray(calibration.sky.horizon));
 for(const [key,value] of Object.entries(calibration.parameters))assignUniform(cloud.parameterUniforms[key],value);
 for(const [key,value] of Object.entries({...calibration.properties,...calibration.march})){if(cloud.marchNode[key]?.isNode)assignUniform(cloud.marchNode[key],value);else if(key in cloud.marchNode)cloud.marchNode[key]=value;}
 for(const key of ['shapeDetail','turbulence','lightShafts','haze'])cloud[key]=calibration.features[key];cloud.marchNode.accurateSunSkyLight=calibration.features.accurateSunSkyLight;cloud.marchNode.accuratePhaseFunction=calibration.features.accuratePhaseFunction;
 cloud.setCloudLayers(calibration.layers);cloud.coverage=calibration.parameters.coverage;cloud.shadowNode.shadowUniforms.maxShadowFilterRadius.value=14;
 for(const [key,value] of Object.entries(calibration.shadow)){if(key==='mapSize')cloud.shadowNode.shadowMaps.mapSize.fromArray(value);else if(key==='cascadeCount')cloud.shadowNode.cascadeCount=value;else if(cloud.shadowNode[key]?.isNode)assignUniform(cloud.shadowNode[key],value);else if(key in cloud.shadowNode.shadowMaps)cloud.shadowNode.shadowMaps[key]=value;}
 cloud.localWeatherVelocity.set(0,0);cloud.shapeVelocity.set(0,0,0);cloud.shapeDetailVelocity.set(0,0,0);
}

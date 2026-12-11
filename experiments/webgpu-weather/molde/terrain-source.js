// Molde specialization of game.js:addTerrainAerialPerspective. Source arithmetic
// is retained; coast coverage and Beer shadows are supplied by native TSL.
import * as THREE from 'three';
import {addTerrainSurfaceDetail} from '../../../src/scenery/terrain/terrain-surface-detail.js';
import {SITE} from './geography.js';
const naturalPhotoTerrain=false,selectedLocation='molde',AIRPORT={...SITE,widthM:SITE.widthM};
const terrainNeutralGrade={value:0},terrainSourcePreview={value:0},bjorliAlignmentPhoto={value:0};
const gameplayCoast=null,environment={lakeShoreline:null},vossGrassDetail=null,vossGroundSample=null,vossRgbTexture=null,terrainLightingTrial=null,photographicTerrain=null;
export function createMoldeTerrainSource(material,strength=1,clipmap=false){
 const neutralFrenchTerrain=naturalPhotoTerrain;
 if(clipmap){material.userData.clipMin=new THREE.Vector2(1e9,1e9);material.userData.clipMax=new THREE.Vector2(-1e9,-1e9)}
 material.onBeforeCompile=shader=>{
  shader.uniforms.terrainNeutralGrade=terrainNeutralGrade;
  shader.uniforms.terrainSourcePreview=terrainSourcePreview;
  shader.fragmentShader='uniform float terrainNeutralGrade,terrainSourcePreview;\n'+shader.fragmentShader;
  shader.vertexShader=`attribute float biome;\nvarying float vTerrainBiome;\nvarying vec3 vTerrainWorldPosition;\n${shader.vertexShader}`.replace('#include <begin_vertex>',`#include <begin_vertex>\n vTerrainBiome=biome;`).replace('#include <project_vertex>',`vTerrainWorldPosition=(modelMatrix*vec4(transformed,1.0)).xyz;\n#include <project_vertex>`);
  shader.fragmentShader=`varying float vTerrainBiome;\nvarying vec3 vTerrainWorldPosition;\n${shader.fragmentShader}`;
  if(selectedLocation==='molde'||selectedLocation==='bjorli'){
   // Cut the satellite pavement out under the authored runway, rather than
   // letting independently biased terrain LODs compete with the asphalt.
   const heading=THREE.MathUtils.degToRad(AIRPORT.headingDeg);
   shader.uniforms.runwayAxis={value:new THREE.Vector2(Math.sin(heading),-Math.cos(heading))};
   shader.uniforms.runwayHalfSize={value:new THREE.Vector2(AIRPORT.widthM/2-.05,AIRPORT.runwayM/2-.05)};
   shader.uniforms.terrainPhotoOnly=bjorliAlignmentPhoto;
   shader.uniforms.runwayCenter={value:selectedLocation==='bjorli'?new THREE.Vector2(BJORLI_RUNWAY.centerX,BJORLI_RUNWAY.centerZ):new THREE.Vector2()};
   shader.fragmentShader='uniform float terrainPhotoOnly;uniform vec2 runwayCenter;uniform vec2 runwayAxis;uniform vec2 runwayHalfSize;\n'+shader.fragmentShader;
   shader.fragmentShader=shader.fragmentShader.replace('void main() {',`void main() {
    vec2 runwayPosition=vec2(dot(vTerrainWorldPosition.xz-runwayCenter,vec2(-runwayAxis.y,runwayAxis.x)),dot(vTerrainWorldPosition.xz-runwayCenter,runwayAxis));
    if(terrainPhotoOnly<.5&&all(lessThan(abs(runwayPosition),runwayHalfSize)))discard;`);
  }
  if(gameplayCoast){
   applyCoastTerrainMask(shader,gameplayCoast);
  }
  if(environment.lakeShoreline&&new URLSearchParams(location.search).get('laketerrain')!=='0')applyLakeTerrainMask(shader,environment.lakeShoreline);
  // Let mapped ground types participate in the standard physically based
  // lighting pass: wet ground is smoother, fields/settlements moderately
  // rough, and forest/scrub remain strongly diffuse.
  shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
   float pbrBiome=floor(vTerrainBiome+.5);
   if(pbrBiome==5.0)roughnessFactor=mix(roughnessFactor,.72,.55);
   else if(pbrBiome==4.0)roughnessFactor=mix(roughnessFactor,.86,.45);
   else if(pbrBiome==6.0)roughnessFactor=mix(roughnessFactor,.82,.4);
   else if(pbrBiome>0.0)roughnessFactor=mix(roughnessFactor,.97,.5);`);
  if(clipmap){
   shader.uniforms.terrainClipMin={value:material.userData.clipMin};shader.uniforms.terrainClipMax={value:material.userData.clipMax};
   shader.vertexShader=`varying vec2 vTerrainClipPosition;\n${shader.vertexShader}`.replace('#include <begin_vertex>',`#include <begin_vertex>\n vTerrainClipPosition=position.xz;`);
   shader.fragmentShader=`uniform vec2 terrainClipMin;\nuniform vec2 terrainClipMax;\nvarying vec2 vTerrainClipPosition;\n${shader.fragmentShader}`.replace('void main() {',`void main() {\n if(vTerrainClipPosition.x>terrainClipMin.x&&vTerrainClipPosition.x<terrainClipMax.x&&vTerrainClipPosition.y>terrainClipMin.y&&vTerrainClipPosition.y<terrainClipMax.y)discard;`);
  }
  shader.fragmentShader=shader.fragmentShader.replace('#include <fog_fragment>',`#ifdef USE_FOG
    // Open mapping supplies the macro biome; stable world-space frequencies
    // restore close detail without magnifying or repeating the aerial image.
    float biomeCode=floor(vTerrainBiome+.5);
    float groundPixelFootprint=max(length(dFdx(vTerrainWorldPosition)),length(dFdy(vTerrainWorldPosition)));
    float groundFineFilter=1.0-smoothstep(1.0,4.0,groundPixelFootprint);
    float macroNoise=sin(vTerrainWorldPosition.x*.037+sin(vTerrainWorldPosition.z*.021))*sin(vTerrainWorldPosition.z*.043);
    float fineNoise=sin(vTerrainWorldPosition.x*.41)*sin(vTerrainWorldPosition.z*.37)+sin((vTerrainWorldPosition.x-vTerrainWorldPosition.z)*.17);
    macroNoise*=1.0-smoothstep(10.0,40.0,groundPixelFootprint);fineNoise*=groundFineFilter;
    vec3 biomeTint=gl_FragColor.rgb;float biomeMix=0.0;
    if(biomeCode==1.0){biomeTint=gl_FragColor.rgb*vec3(.72,.9,.72);biomeMix=.16;}
    else if(biomeCode==2.0){biomeTint=gl_FragColor.rgb*vec3(.91,.96,.75);biomeMix=.12;}
    else if(biomeCode==3.0){biomeTint=gl_FragColor.rgb*vec3(.94,1.08,.82);biomeMix=.13;}
    else if(biomeCode==4.0${selectedLocation==='bjorli'?' && max(abs(vTerrainWorldPosition.x),abs(vTerrainWorldPosition.z))>1600.':''}){float rows=.5+.5*sin((vTerrainWorldPosition.x+vTerrainWorldPosition.z*.24)*.48)*groundFineFilter;biomeTint=gl_FragColor.rgb*mix(vec3(.93,.98,.79),vec3(1.04,1.01,.82),rows);biomeMix=.18;}
    else if(biomeCode==5.0){biomeTint=gl_FragColor.rgb*vec3(.72,.86,.82);biomeMix=.2;}
    else if(biomeCode==6.0){biomeTint=gl_FragColor.rgb*vec3(.88,.88,.86);biomeMix=.14;}
    float mappedDetailFade=1.0-smoothstep(900.0,4200.0,vFogDepth);
    gl_FragColor.rgb=mix(gl_FragColor.rgb,biomeTint,biomeMix*mappedDetailFade);
    gl_FragColor.rgb*=1.0+(macroNoise*.025+fineNoise*.012)*mappedDetailFade;
    // Stable world-space grass/scrub shading supplies close surface detail
    // without geometry that would shimmer or overload high-altitude views.
    float vegetationDetail=(sin(vTerrainWorldPosition.x*.31)*sin(vTerrainWorldPosition.z*.27)+sin((vTerrainWorldPosition.x+vTerrainWorldPosition.z)*.11))*.5;
    float vegetationDetailFade=1.0-smoothstep(450.0,2200.0,vFogDepth);
    float vegetationGreenMask=smoothstep(-.03,.09,gl_FragColor.g-(gl_FragColor.r+gl_FragColor.b)*.5);
    gl_FragColor.rgb*=1.0+vegetationDetail*.035*vegetationDetailFade*vegetationGreenMask*groundFineFilter;
    gl_FragColor.rgb=pow(max(gl_FragColor.rgb,vec3(0.0)),vec3(1.015));
    float terrainNearLuma=dot(gl_FragColor.rgb,vec3(0.2126,0.7152,0.0722));
    float terrainGradeDistance=smoothstep(2500.0,18000.0,vFogDepth);
    float terrainSaturation=mix(mix(1.045,1.015,terrainGradeDistance),1.03,terrainNeutralGrade);
    gl_FragColor.rgb=max(mix(vec3(terrainNearLuma),gl_FragColor.rgb,terrainSaturation),vec3(0.0));
    // Multiplicative contrast preserves dark photographic detail instead of
    // clipping shadowed forest into solid black patches around an 18% pivot.
    float terrainContrast=mix(mix(.98,1.045,smoothstep(.04,.55,terrainNearLuma)),1.0,terrainGradeDistance);
    gl_FragColor.rgb*=terrainContrast;
    // Aerial photographs already contain natural vegetation colour and light.
    // Anchor their chroma to the source image rather than boosting green or
    // inheriting blue sky illumination twice. Keep rendered luminance so that
    // terrain shading, cloud shadows and time-of-day lighting still apply.
    gl_FragColor.rgb*=mix(mix(vec3(1.015,1.0,.99),vec3(1.0),terrainGradeDistance),vec3(1.0),terrainNeutralGrade);
    vec3 ignPhotoColour=linearToOutputTexel(vec4(diffuseColor.rgb,1.0)).rgb;
    float ignPhotoLuma=dot(ignPhotoColour,vec3(.2126,.7152,.0722));
    float ignRenderedLuma=dot(gl_FragColor.rgb,vec3(.2126,.7152,.0722));
    vec3 ignNaturalColour=ignPhotoColour*(ignRenderedLuma/max(ignPhotoLuma,.001));
    gl_FragColor.rgb=mix(gl_FragColor.rgb,ignNaturalColour,terrainNeutralGrade*.8);
    // Use the same effective (rain-adjusted) visibility as Three's fog.
    // The former fixed ramps now represent a hazy 35 km reference day.
    // Higher visibility moves both terrain haze layers farther away live.
    float terrainHazeDistance=vFogDepth;
    #ifdef FOG_EXP2
     terrainHazeDistance=vFogDepth*max(fogDensity,0.0)*(35000.0/1.4);
    #endif
    float terrainAerial=smoothstep(3200.0,32000.0,terrainHazeDistance)*${strength.toFixed(2)};
    float terrainLuma=dot(gl_FragColor.rgb,vec3(0.2126,0.7152,0.0722));
    gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(terrainLuma),terrainAerial*mix(.14,.06,terrainNeutralGrade));
    gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,terrainAerial*mix(.14,.04,terrainNeutralGrade));
    // At long range, airborne moisture removes green saturation and local
    // contrast before the ridge disappears into the sky. This second, gentle
    // stage fixes the dark cut-out silhouette without bleaching the useful
    // middle-distance terrain.
    // The photographic clipmap itself often forms the visible skyline, so the
    // blue-distance treatment must begin before the untextured outer ring.
    // A linear ramp reads more naturally across successive mountain ridges
    // than a late smoothstep that leaves the first horizon ridge olive-brown.
    // Preserve local colour and contrast through the useful soaring view.
    // Starting this ramp too close produced a milky band over the first ridge.
    float horizonAerial=clamp((terrainHazeDistance-4200.0)/22000.0,0.0,1.0)*${strength.toFixed(2)};
    float hazedLuma=dot(gl_FragColor.rgb,vec3(0.2126,0.7152,0.0722));
    vec3 coolHorizon=fogColor*mix(vec3(.56,.68,.9),vec3(.70,.74,.77),terrainNeutralGrade);
    vec3 horizonTarget=mix(vec3(hazedLuma*.7),coolHorizon,.94);
    gl_FragColor.rgb=mix(gl_FragColor.rgb,horizonTarget,horizonAerial*mix(.82,.30,terrainNeutralGrade));
   #endif
   #include <fog_fragment>`);
  if(material.isMeshStandardMaterial)addTerrainSurfaceDetail(shader,{aerialVegetation:selectedLocation==='molde',scannedGround:selectedLocation==='bjorli'?bjorliGroundTextures():null});
  if(material.userData.elevationNormals)applyElevationNormals(shader,material.userData.elevationNormals,terrainReliefEnabled);
  if(material.isMeshStandardMaterial&&vossGrassDetail&&!vossRgbTexture)addVossGrassDetail(shader,vossGrassDetail);
  if(material.isMeshStandardMaterial&&vossGroundSample&&!vossRgbTexture)addVossGroundSample(shader,vossGroundSample);
  if(material.isMeshStandardMaterial&&vossRgbTexture)addVossRgbTexture(shader,vossRgbTexture);
  if(material.isMeshStandardMaterial&&terrainLightingTrial)terrainLightingTrial.apply(shader);
  if(photographicTerrain)photographicTerrain.apply(shader);
  // Diagnostic only: raw decoded photo colour, directly to the display target.
  // Runs after every grading/lighting hook and bypasses the postprocess pass.
  shader.fragmentShader=shader.fragmentShader.replace(/}\s*$/,`\n#ifdef USE_MAP\nif(terrainSourcePreview>.5)gl_FragColor=linearToOutputTexel(vec4(texture2D(map,vMapUv).rgb,gl_FragColor.a));\n#endif\n}`);
 };
 material.customProgramCacheKey=()=>`terrain-aerial-detail-v3-${neutralFrenchTerrain?'neutral-ign':'standard'}-${strength.toFixed(2)}-${clipmap?'clip':'full'}-${!!material.userData.elevationNormals}`;return material;
}

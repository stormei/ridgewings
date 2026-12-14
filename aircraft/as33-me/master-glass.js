import {DoubleSide,FrontSide,MeshPhysicalMaterial,Vector2,Vector3} from 'three';
import {createDiscusCanopyGlass} from '../discus2c-rebuild/cockpit-optics.js';

// All dimensions derive from the fitted lenses in the approved mesh.
// A curved gauge, the compass window and the AR coated screens each have a
// different surface response. The optical tint is independent of the case.
const covers={
 speed:      [.073,1.00,.052,true],
 mechanical: [.078,1.00,.052,true],
 vario:      [.089, .74,.023,true],
 compass:    [.070, .88,.027,false],
 LX9070:     [.105, .54,.009,false],
 ACD57:      [.099, .60,.012,false],
 CU34:       [.112, .59,.010,false]
};

export function makeMasterLens(mesh,id,reflection){
 const [roughness,reflectance,sag,round]=covers[id];
 const display=['LX9070','ACD57','CU34','vario'].includes(id);
 const geometry=mesh.geometry;
 geometry.computeBoundingBox();
 const centre=geometry.boundingBox.getCenter(new Vector3());
 const size=geometry.boundingBox.getSize(new Vector3());
 const m=new MeshPhysicalMaterial({
  name:'AS 33 Me · '+id+' optical cover',color:0,metalness:0,roughness,
  ior:1.52,specularIntensity:reflectance,envMap:reflection,
  envMapIntensity:display ? .86 : 1.10,side:FrontSide,depthWrite:false,transparent:true
 });
 m.specularColor.setRGB(...(display?[.74,.86,1]:[.96,.985,1]));
 m.userData={instrumentGlass:true,navigationGlass:id==='LX9070',displayGlass:display?id:null};
 // Draw the dashboard after opaque needles, before the separately rendered canopy.
 mesh.renderOrder=3;
 m.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,{
   uMeCentre:{value:new Vector2(centre.x,centre.y)},
   uMeRadius:{value:new Vector2(size.x*.5,size.y*.5)},uMePower:{value:reflectance},
   uMeSag:{value:sag}
  });
  shader.vertexShader=`
   uniform vec2 uMeCentre,uMeRadius;
   varying vec2 vMeP;
   varying vec3 vMeAxisX,vMeAxisY;
  `+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   vMeP=(position.xy-uMeCentre)/uMeRadius;
   vMeAxisX=normalize(normalMatrix*vec3(1.,0.,0.));
   vMeAxisY=normalize(normalMatrix*vec3(0.,1.,.157));
  `);
  shader.fragmentShader=`
   uniform float uMePower,uMeSag;
   uniform vec2 uMeRadius;
   varying vec2 vMeP;
   varying vec3 vMeAxisX,vMeAxisY;
  `+shader.fragmentShader
   .replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    vec2 margin=(1.-abs(vMeP))*uMeRadius;
    float seat=${round?'(1.-length(vMeP))*uMeRadius.x':'min(margin.x,margin.y)'};
    vec2 slope=${round?'vMeP':'sign(vMeP)*(1.-smoothstep(vec2(.0),vec2(.0013),margin))'};
    float lip=1.-smoothstep(.00003,.0010,seat);
    vec2 curve=vMeP*uMeSag+slope*lip*.19;
    normal=normalize(normal+vMeAxisX*curve.x+vMeAxisY*curve.y);
    roughnessFactor+=.04*lip;
   `)
   .replace('#include <opaque_fragment>',`
    // Use full dielectric Fresnel on the rolled edge, with a weaker front
    // reflection on anti-glare glass. Preserve shadowing from the real bezel.
    float facingMe=clamp(dot(normal,geometryViewDir),0.,1.);
    float grazing=pow(1.-facingMe,5.);
    float gasket=exp(-max(0.,seat)/.00078);
    float lensAlpha=clamp(mix(.080*uMePower,1.,grazing)+.21*gasket,.01,.98);
    // Retain linear specular energy before the aircraft cubemap compositor.
    vec3 highlight=reflectedLight.directSpecular;
    // Bound a direct solar glint in HDR before the final scene-wide
    // exposure pass. The weaker AR treatment still shows the sky.
    float directPeak=max(highlight.r,max(highlight.g,highlight.b));
    highlight/=1.+directPeak/(.95*uMePower*uMePower);
    vec3 reflected=reflectedLight.indirectSpecular;
    vec3 glint=vec3(.71,.82,1.)*lip*lip*uMePower*.026;
    outgoingLight=(highlight+reflected+glint)/lensAlpha;
    #include <opaque_fragment>
    // The added cockpit reflection has now replaced the appropriate sky
    // rays. Keep the dimmest coatings clear while giving bright sun flecks
    // enough coverage to survive tone mapping and ordinary alpha blending.
    float peak=max(gl_FragColor.r,max(gl_FragColor.g,gl_FragColor.b));
    float coverage=mix(lensAlpha,.63,smoothstep(.40,4.5,peak));
    gl_FragColor.rgb*=lensAlpha/coverage;
    gl_FragColor.a=coverage;
   `);
 };
 m.customProgramCacheKey=()=>round?'me-gauge-dome-1':'me-window-1';
 return m;
}

export function makeMasterCanopy(source,reflection){
 const m=createDiscusCanopyGlass(source,{name:source.name});
 m.envMap=reflection;m.roughness=.028;m.thickness=.003;m.ior=1.49;
 m.side=DoubleSide;m.specularIntensity=.88;
 m.specularColor.setRGB(.92,.975,1.);
 m.envMapIntensity=1.12;
 // A slight optical variation in the moulded acrylic, attached to the
 // canopy rather than the camera. Keep the view through its centre clear.
 m.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 vMeAcrylic;\n'+shader.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\n vMeAcrylic=position;');
  shader.fragmentShader='varying vec3 vMeAcrylic;\n'+shader.fragmentShader.replace('#include <normal_fragment_maps>',`
   #include <normal_fragment_maps>
   float ripple=sin(dot(vMeAcrylic,vec3(21.,16.,6.)))*sin(dot(vMeAcrylic,vec3(-8.,4.,18.)));
   float edge=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.);
   roughnessFactor+=.012+.005*ripple+.009*edge;
  `);
 };
 m.customProgramCacheKey=()=> 'me-formed-acrylic-1';
 return m;
}

// The gauge covers look aft across the pilot position. Project their
// reflection onto the backrest plane for near-field parallax, then filter
// both radiance and coverage over the lens' specular footprint. Sampling
// individual depth shells here made seat/sky boundaries crawl in motion.
// Retain full depth reconstruction on the wrap-around canopy.
export const lensSampler={
 key:'-me-lens-2',
 glsl:`
 vec4 sampleInstrumentInterior(vec3 origin,vec3 direction,float roughness){
  vec3 point=(uDiscusViewToInterior*vec4(origin,1.)).xyz;
  vec3 ray=normalize(mat3(uDiscusViewToInterior)*direction);
  float distanceToSeat=clamp((-1.86-point.z)/min(-.05,ray.z),.05,1.4);
  vec3 rayAtSeat=normalize(point-uDiscusInteriorEye+ray*distanceToSeat);
  vec3 lookup=normalize(mix(ray,rayAtSeat,smoothstep(.14,.65,-ray.z)));
  float lod=clamp(log2(256.*roughness*roughness*8.),2.,5.);
  vec4 current=textureLod(uDiscusInterior,lookup,lod);
  vec4 previous=textureLod(uDiscusInteriorPrevious,lookup,lod);
  vec4 hit=mix(previous,current,uDiscusInteriorBlend);
  // Depth is encoded from .25 to 1, with zero for sky. At the backrest
  // the opaque value is .40. RGB is already weighted by surface coverage.
  float coverage=smoothstep(.0,.40,hit.a);
  return vec4(hit.rgb,coverage);
 }`
};

// Side-window mouldings are seen through the large sheet. Composite their
// highlights with the scenery before the canopy copies the opaque depth.
// One pass per moulding avoids stacking two refraction captures at the vent.
export function makeVentGuide(source,reflection){
 const m=new MeshPhysicalMaterial({
  name:source.name+' · clear',color:0xc2dce1,roughness:.095,metalness:0,
  ior:1.58,envMap:reflection,envMapIntensity:1.25,
  transparent:true,depthWrite:false,side:DoubleSide
 });
 m.forceSinglePass=true;
 m.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
   float rim=pow(1.-clamp(dot(normal,geometryViewDir),0.,1.),3.);
   float veil=mix(.16,.82,rim);
   vec3 scatter=(reflectedLight.directDiffuse+reflectedLight.indirectDiffuse)*.30;
   outgoingLight=scatter+(reflectedLight.directSpecular+reflectedLight.indirectSpecular)/veil;
   diffuseColor.a=veil;
   #include <opaque_fragment>
  `);
 };
 m.customProgramCacheKey=()=> 'me-vent-guide-1';
 return m;
}

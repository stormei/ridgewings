import {BufferAttribute,DataTexture,LinearMipmapLinearFilter,LinearFilter,RGFormat,UnsignedByteType,Vector2,Vector4} from 'three';

// The sidecar is tied to v1.0 vertex order. It never replaces an authored UV
// set, the carbon normal map, or an independently animated display texture.
export function decodeVisibility(bytes){
 const size=new DataView(bytes.buffer,bytes.byteOffset).getUint32(0,true);
 const header=JSON.parse(new TextDecoder().decode(bytes.subarray(4,4+size)));
 const [w,h]=header.size,end=4+size+w*h*2;
 if(header.version!==1||bytes.length<end)throw Error('Invalid Me visibility map');
 const map=new DataTexture(bytes.subarray(4+size,end),w,h,RGFormat,UnsignedByteType);
 map.name='AS 33 Me · contact / daylight';map.generateMipmaps=true;
 map.minFilter=LinearMipmapLinearFilter;map.magFilter=LinearFilter;map.anisotropy=4;map.needsUpdate=true;
 return {map,header,vertices:bytes.subarray(end)};
}
export async function loadVisibility(){
 try{
  const response=await fetch(new URL('./master-visibility.bin',import.meta.url));
  if(!response.ok)throw Error('Cockpit lightmap '+response.status);
  const stream=response.body.pipeThrough(new DecompressionStream('gzip'));
  return decodeVisibility(new Uint8Array(await new Response(stream).arrayBuffer()));
 }catch(error){
  console.warn('AS 33 Me lighting fallback to authored AO',error);
  return null;
 }
}

function patch(m,tag,apply){
 const compile=m.onBeforeCompile,key=m.customProgramCacheKey();
 m.onBeforeCompile=function(shader,renderer){compile.call(this,shader,renderer);apply(shader);};
 m.customProgramCacheKey=()=>key+'-me-v1-'+tag;
 m.needsUpdate=true;
}

// Occlusion depends on access to the canopy. Keep direct sunlight and sharp
// metal highlights separate from the broad sky and bounce contribution.
const balance=`
 float nearLight=clamp(meLight.r,0.,1.);
 float skyAccess=smoothstep(.005,.86,meLight.g);
 float bounce=mix(.32,1.09,skyAccess);
 float contact=mix(.31,1.,pow(nearLight,1.45));
 reflectedLight.indirectDiffuse*=contact*bounce;
 reflectedLight.indirectSpecular*=contact*mix(.27,1.,skyAccess);
 reflectedLight.directDiffuse*=mix(.60,1.,contact)*mix(.83,1.,skyAccess);
 reflectedLight.directSpecular*=mix(.70,1.,nearLight);
`;

// The pointer enamel floats 3.6–4 mm above the dial. The moving hand already
// casts direct shadows. Integrate its soft occlusion of the broad sky in the
// dial plane as well, including when the coaming shades the whole instrument.
function bindPointer(model,mesh,part){
 const name=part==='speed'?'R2 Airspeed hand':'R2 Variometer hand';
 let pointer;
 model.traverse(o=>{if(o.userData.name===name)pointer=o;});
 const pos=pointer.geometry.attributes.position,tip=new Vector2();
 const aspect=Math.hypot(1,.157);
 for(let i=0;i<pos.count;i++){
  const x=pos.getX(i),y=pos.getY(i)*aspect;
  if(x*x+y*y>tip.lengthSq())tip.set(x,y);
 }
 const origin=new Vector2(pointer.position.x-mesh.position.x,pointer.position.y-mesh.position.y);
 return shader=>{
  shader.uniforms.uMePointer={value:pointer.quaternion};
  shader.uniforms.uMeRest={value:tip};
  shader.uniforms.uMeOrigin={value:origin};
  shader.vertexShader='uniform vec2 uMeOrigin; varying vec2 vMeDial;\n'+shader.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\n vMeDial=(position.xy-uMeOrigin)*vec2(1.,1.01225);');
  shader.fragmentShader=`
   uniform vec4 uMePointer;
   uniform vec2 uMeRest;
   varying vec2 vMeDial;
  `+shader.fragmentShader.replace('#include <aomap_fragment>',`
   #include <aomap_fragment>
   float sa=dot(uMePointer.xyz,normalize(vec3(0.,-.157,1.)));
   float c=1.-2.*sa*sa,s=2.*sa*uMePointer.w;
   vec2 tip=mat2(c,s,-s,c)*uMeRest;
   float t=clamp(dot(vMeDial,tip)/dot(tip,tip),-.10,1.);
   vec2 off=vMeDial-tip*t;
   float shade=exp(-dot(off,off)/.0000065)*mix(.49,.21,t);
   reflectedLight.indirectDiffuse*=1.-shade;
   reflectedLight.indirectSpecular*=1.-shade;
   totalEmissiveRadiance*=1.-shade;
  `);
 };
}

export function applyVisibility(model,bake){
 const {map,header,vertices}=bake;
 const [w,h]=header.size,done=new Set();
 let planes=0,surfaces=0;
 model.traverse(mesh=>{
  const name=mesh.userData.name;
  if(!mesh.isMesh||!name?.startsWith('R2 '))return;
  const part=name.slice(3),tile=header.planes[part],index=header.vertices[part];
  const mat=mesh.material;
  if(tile){
   const [x,y,,,scale,u,v]=tile;
   const placement=new Vector4(1000*scale/w,1000*scale/h,(x-u*scale)/w,(y-v*scale)/h);
   // One shader across all tiles. The placement lives on the material,
   // never on a global transform or a shared cockpit display.
   const surface=mesh.material=mat.clone();
   surface.onBeforeCompile=mat.onBeforeCompile;
   surface.customProgramCacheKey=mat.customProgramCacheKey;
   const display=surface.isMeshBasicMaterial;
   patch(surface,display?'lcd':'panel',shader=>{
    shader.uniforms.uMeTile={value:placement};shader.uniforms.uMeAtlas={value:map};
    shader.vertexShader='uniform vec4 uMeTile; varying vec2 vMeTile;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
     #include <begin_vertex>
     vMeTile=position.xy*uMeTile.xy+uMeTile.zw;
    `);
    shader.fragmentShader='uniform sampler2D uMeAtlas; varying vec2 vMeTile;\n'+shader.fragmentShader;
    const hook=display?'#include <map_fragment>':'#include <aomap_fragment>';
    shader.fragmentShader=shader.fragmentShader.replace(hook,hook+`
     vec2 meLight=texture2D(uMeAtlas,vMeTile).rg;
    `+(display?`
     // A recessed LCD emits light. Only the light guide vignette and the
     // contact with the gasket attenuate it, even on the shaded side.
     diffuseColor.rgb*=mix(.57,1.,smoothstep(.02,.92,meLight.r));
    `:balance));
   });
   if(part==='speed'||part==='mechanical')patch(surface,'pointer',bindPointer(model,mesh,part));
   planes++;return;
  }
  if(!index||!mat.isMeshStandardMaterial)return;
  const [start,count]=index;
  if(count!==mesh.geometry.attributes.position.count||start+count>vertices.length)return;
  mesh.geometry.setAttribute('meDaylight',new BufferAttribute(vertices.subarray(start,start+count),1,true));
  surfaces++;
  if(done.has(mat))return;
  done.add(mat);
  patch(mat,'access',shader=>{
   shader.vertexShader='attribute float meDaylight; varying float vMeDaylight;\n'+shader.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\n vMeDaylight=meDaylight;');
   shader.fragmentShader='varying float vMeDaylight;\n'+shader.fragmentShader.replace('#include <aomap_fragment>',`
    #include <aomap_fragment>
    // Close contact is already included in the vertex colours for hardware.
    vec2 meLight=vec2(1.,vMeDaylight);
   `+balance);
  });
 });
 return {planes,surfaces};
}

import * as THREE from 'three/webgpu';
// Original simulator cloud-card geometry and shading, translated by the native material port.
function cloudTexture() {
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256;const ctx=canvas.getContext('2d'),image=ctx.createImageData(256,256),data=image.data;
  for(let y=0;y<256;y++)for(let x=0;x<256;x++){const nx=(x-128)/128,ny=(y-128)/128,r=Math.sqrt(nx*nx+ny*ny),noise=Math.sin(nx*13.7+Math.sin(ny*8.1))*.07+Math.sin(ny*19.3-nx*4.2)*.045+Math.sin((nx+ny)*31.1)*.025,density=THREE.MathUtils.smoothstep(1-r+noise,.02,.72),soft=density*density*(3-2*density),o=(y*256+x)*4,light=218+Math.round((1-ny)*14);data[o]=light;data[o+1]=light+4;data[o+2]=Math.min(255,light+8);data[o+3]=Math.round(soft*255)}
  ctx.putImageData(image,0,0);const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;return texture;
}

function weatherNoiseTexture(){
  const low=document.createElement('canvas');low.width=low.height=32;const lowCtx=low.getContext('2d'),pixels=lowCtx.createImageData(32,32);let seed=91473;
  for(let i=0;i<pixels.data.length;i+=4){seed=Math.imul(seed,1664525)+1013904223>>>0;const value=65+(seed>>>24)*.72;pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=value;pixels.data[i+3]=255}lowCtx.putImageData(pixels,0,0);
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256;const ctx=canvas.getContext('2d');ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(low,0,0,256,256);
  const texture=new THREE.CanvasTexture(canvas);texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;return texture;
}


export function createPerformanceClouds(scene,sunDirection){
  const cloudMap=cloudTexture(),cloudRoot=new THREE.Group();scene.add(cloudRoot);
  const random=(()=>{let s=481516;return()=>((s=Math.imul(1664525,s)+1013904223>>>0)/4294967296)})();
  // The volumetric layer owns nearby weather. These inexpensive cards extend
  // the same cloud streets into the 8-25 km horizon where full ray marching
  // contributes little detail but a photographic sky still needs many cells.
  const cloudOffsets=[],cloudScales=[],cloudColors=[],cloudRanks=[],thermalCells=[],cloudCount=72,cloudsPerStreet=9;
  for(let i=0;i<cloudCount;i++){
    const street=Math.floor(i/cloudsPerStreet)-(cloudCount/cloudsPerStreet-1)/2,slot=i%cloudsPerStreet-(cloudsPerStreet-1)/2,development=.08+random()*.92,size=440+development*1180,base=1580+random()*360,height=base+size*.12,centerX=slot*4200+(random()-.5)*1700,centerZ=street*3500+(random()-.5)*1450,rank=(i+1)/cloudCount;
    const puffs=5+Math.floor(development*5);thermalCells.push({x:centerX,z:centerZ,base,radius:size*(.56+random()*.13),strength:1.2+development*3.3,rank});
    for(let p=0;p<puffs;p++){
      const vertical=p<2?-.28+random()*.045:-.1+Math.pow(random(),.68)*(.95+development*.55),puffSize=size*(p<2?.34+random()*.2:.2+random()*.29),shade=vertical<-.18?[.65+development*.06,.7+development*.05,.74+development*.04]:vertical>.52?[1.,1.,.99]:[.88,.91,.93];
      cloudOffsets.push(centerX+(random()-.5)*size*1.45,height+vertical*size*.42,centerZ+(random()-.5)*size*.72);
      cloudScales.push(puffSize*(1.22+random()*.52),puffSize*(.78+random()*.34));cloudColors.push(...shade);cloudRanks.push(rank);
    }
  }
  const cloudBase=new THREE.PlaneGeometry(1,1),cloudGeometry=new THREE.InstancedBufferGeometry();cloudGeometry.index=cloudBase.index;cloudGeometry.setAttribute('position',cloudBase.attributes.position);cloudGeometry.setAttribute('uv',cloudBase.attributes.uv);cloudGeometry.setAttribute('instanceOffset',new THREE.InstancedBufferAttribute(new Float32Array(cloudOffsets),3));cloudGeometry.setAttribute('instanceScale',new THREE.InstancedBufferAttribute(new Float32Array(cloudScales),2));cloudGeometry.setAttribute('instanceColor',new THREE.InstancedBufferAttribute(new Float32Array(cloudColors),3));cloudGeometry.setAttribute('instanceRank',new THREE.InstancedBufferAttribute(new Float32Array(cloudRanks),1));cloudGeometry.instanceCount=cloudRanks.length;
  const fallbackDirect={value:new THREE.Color(0xffffff)},fallbackSky={value:new THREE.Color(0xffffff)};
  const cloudUniforms={uMap:{value:cloudMap},uCoverage:{value:.65},uScale:{value:1},uSunDirection:{value:sunDirection.clone()}};
  cloudUniforms.uDirect=fallbackDirect;cloudUniforms.uSkyLight=fallbackSky;
  const cloudMaterial=new THREE.ShaderMaterial({uniforms:cloudUniforms,transparent:true,depthWrite:false,depthTest:true,fog:true,vertexShader:`
    attribute vec3 instanceOffset;attribute vec2 instanceScale;attribute vec3 instanceColor;attribute float instanceRank;uniform float uCoverage,uScale;uniform vec3 uSunDirection;varying vec2 vUv;varying vec2 vSunScreen;varying vec3 vColor;varying float vDistance;
    
    void main(){vUv=uv;vColor=instanceColor;vec3 sunView=mat3(viewMatrix)*uSunDirection;vSunScreen=normalize(sunView.xy+vec2(.0001));float limit=min(1.,uCoverage/.5);vec4 mvPosition=modelViewMatrix*vec4(instanceOffset,1.);vDistance=-mvPosition.z;mvPosition.xy+=position.xy*instanceScale*uScale;gl_Position=projectionMatrix*mvPosition;if(instanceRank>limit)gl_Position=vec4(2.,2.,2.,1.);
    
    }
  `,fragmentShader:`
    uniform sampler2D uMap;uniform vec3 uDirect,uSkyLight;varying vec2 vUv;varying vec2 vSunScreen;varying vec3 vColor;varying float vDistance;
    uniform vec3 nativeFogColor;uniform float nativeFogDensity;
    void main(){vec4 texel=texture2D(uMap,vUv);float farField=smoothstep(5200.,8600.,vDistance);float distanceFade=1.-smoothstep(36000.,52000.,vDistance);float alpha=texel.a*.61*farField*distanceFade;if(alpha<.022)discard;vec2 radial=normalize(vUv-.5+vec2(.0001));float sunSide=.5+.5*dot(radial,vSunScreen);float topLight=smoothstep(.08,.84,vUv.y);float silver=pow(1.-texel.a,2.2)*pow(sunSide,2.);vec3 coolShade=vec3(.49,.59,.7),warmLight=vec3(1.1,1.065,1.0);float direct=clamp(.04+topLight*.76+sunSide*.2,0.,1.);vec3 litColor=texel.rgb*vColor*mix(coolShade*uSkyLight,warmLight*uDirect,direct)+silver*.2*uDirect;gl_FragColor=vec4(litColor,alpha);
    
    
    gl_FragColor.rgb=mix(gl_FragColor.rgb,nativeFogColor,1.-exp(-nativeFogDensity*nativeFogDensity*vDistance*vDistance));
    }
  `});
  const cloudMesh=new THREE.Mesh(cloudGeometry,cloudMaterial);cloudMesh.frustumCulled=false;cloudRoot.add(cloudMesh);

  const overcastUniforms={uSkyLight:fallbackSky,uTime:{value:0},uCoverage:{value:.65},uNoise:{value:weatherNoiseTexture()}};
  const overcast=new THREE.Mesh(new THREE.PlaneGeometry(90000,90000),new THREE.ShaderMaterial({uniforms:overcastUniforms,transparent:true,depthWrite:false,depthTest:true,side:THREE.DoubleSide,fog:false,vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`uniform vec3 uSkyLight;uniform float uTime,uCoverage;uniform sampler2D uNoise;varying vec2 vUv;void main(){vec2 p=vUv*15.+vec2(uTime*.0018,uTime*.0007);float n=texture2D(uNoise,p*.065).r*.72+texture2D(uNoise,p*.16+vec2(.41,.23)).r*.28;float layer=smoothstep(.68,.88,uCoverage);float threshold=mix(.76,.22,smoothstep(.68,1.,uCoverage));float density=smoothstep(threshold,threshold+.14,n);float alpha=mix(density*.42,.9,smoothstep(.95,1.,uCoverage))*layer;vec3 color=mix(vec3(.55,.62,.65),vec3(.82,.86,.87),n);gl_FragColor=vec4(color*uSkyLight,alpha);}`}));overcast.rotation.x=-Math.PI/2;overcast.position.y=2750;overcast.renderOrder=1;scene.add(overcast);

  const highCloudUniforms={uDirect:fallbackDirect,uTime:{value:0},uCoverage:{value:.18},uNoise:{value:weatherNoiseTexture()}};
  const highCloudFallback=new THREE.Mesh(new THREE.PlaneGeometry(120000,120000),new THREE.ShaderMaterial({uniforms:highCloudUniforms,transparent:true,depthWrite:false,depthTest:true,side:THREE.DoubleSide,fog:false,vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`uniform vec3 uDirect;uniform float uTime,uCoverage;uniform sampler2D uNoise;varying vec2 vUv;void main(){vec2 wind=vec2(uTime*.0011,uTime*.00035),p=vUv*10.;float broad=texture2D(uNoise,p*.09+wind).r,fine=texture2D(uNoise,p*.31-wind*.7+vec2(.37,.18)).r;float wisps=broad*.72+fine*.28;float threshold=mix(.86,.38,uCoverage);float density=smoothstep(threshold,threshold+.12,wisps);float strands=.72+.28*sin((p.x+p.y*.38)*2.1+fine*5.);float alpha=density*strands*(.08+uCoverage*.28);if(alpha<.008)discard;gl_FragColor=vec4(mix(vec3(.79,.84,.88),vec3(.96,.97,.98),wisps)*uDirect,alpha);}`}));highCloudFallback.rotation.x=-Math.PI/2;highCloudFallback.position.y=6500;highCloudFallback.renderOrder=1;highCloudFallback.visible=false;scene.add(highCloudFallback);


 cloudUniforms.nativeFogColor={value:scene.fog.color};cloudUniforms.nativeFogDensity={value:scene.fog.density};
 const objects=[cloudRoot,overcast,highCloudFallback];let enabled=false;
 function setEnabled(value){enabled=value;cloudRoot.visible=value;overcast.visible=value;highCloudFallback.visible=value;}
 setEnabled(false);
 return {setEnabled,update(position,time,state,daylight){
  cloudUniforms.uCoverage.value=state.cover;cloudUniforms.uScale.value=.72+state.cover*.58;cloudUniforms.uSunDirection.value.copy(sunDirection);cloudUniforms.nativeFogDensity.value=scene.fog.density;
  fallbackDirect.value.copy(daylight.sunColour).multiplyScalar(.08+.92*daylight.palette.daylight);fallbackSky.value.copy(daylight.palette.ambient).lerp(new THREE.Color(0xffffff),.5*daylight.palette.daylight);
  cloudRoot.position.set(position.x*.08,state.base-1600,position.z*.08);cloudRoot.rotation.y=THREE.MathUtils.degToRad(state.windFrom-260);
  overcast.visible=enabled&&state.cover>.68;overcast.position.set(position.x,state.base+state.depth,position.z);overcastUniforms.uCoverage.value=state.cover;overcastUniforms.uTime.value=time;
  highCloudFallback.visible=enabled&&state.highCover>.01;highCloudFallback.position.set(position.x,state.highBase,position.z);highCloudUniforms.uCoverage.value=state.highCover;highCloudUniforms.uTime.value=time;
 },dispose(){for(const root of objects){root.removeFromParent();root.traverse(object=>{object.geometry?.dispose();if(object.material){for(const slot of Object.values(object.material.uniforms||{}))if(slot.value?.isTexture)slot.value.dispose();object.material.dispose();}});}cloudMap.dispose();}};
}

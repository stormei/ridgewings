import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';

const host=document.querySelector('#scene');
const status=document.querySelector('#status');
const checkbox=document.querySelector('#streets');
const buttons=[...document.querySelectorAll('[data-view]')];
const views={
  approach:{eye:[815,252,637],target:[373,10,325]},
  torget:{eye:[500,153,515],target:[389,9,321]},
  map:{eye:[407,790,371],target:[400,0,300]},
};

async function read(file){
  const response=await fetch(new URL(file,import.meta.url));
  if(!response.ok)throw Error(`Unable to load ${file} (HTTP ${response.status})`);
  return response;
}

async function start(){
  const [survey,elevation,colour]=await Promise.all([
    read('bundle/survey.json').then(r=>r.json()),
    read('bundle/surface.i16').then(r=>r.arrayBuffer()).then(bytes=>new Int16Array(bytes)),
    new THREE.TextureLoader().loadAsync(new URL('bundle/survey.webp',import.meta.url).href),
  ]);
  const {cols,rows,traces}=survey;
  if(elevation.length!==cols*rows)throw Error('Survey grid and metadata differ');
  const width=survey.bounds[2]-survey.bounds[0];
  const depth=survey.bounds[3]-survey.bounds[1];

  const renderer=new THREE.WebGLRenderer({antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
  host.append(renderer.domElement);
  const scene=new THREE.Scene();
  scene.background=new THREE.Color('#b4cfdd');
  scene.fog=new THREE.Fog('#a0bccc',700,2100);
  const camera=new THREE.PerspectiveCamera(47,1,1,4500);
  const controls=new OrbitControls(camera,renderer.domElement);
  controls.minDistance=32;
  controls.maxDistance=1600;
  controls.maxPolarAngle=Math.PI*.485;

  colour.colorSpace=THREE.SRGBColorSpace;
  colour.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  const surface=new THREE.PlaneGeometry(width,depth,cols-1,rows-1);
  surface.rotateX(-Math.PI/2);
  surface.translate(width/2,0,depth/2);
  const positions=surface.attributes.position;
  for(let i=0;i<positions.count;i++){
    positions.setY(i,elevation[i]===-32768?-1.5:elevation[i]/100);
  }
  scene.add(new THREE.Mesh(surface,new THREE.MeshBasicMaterial({
    map:colour,alphaTest:.5,
  })));

  const water=new THREE.Mesh(new THREE.PlaneGeometry(4200,3900),new THREE.ShaderMaterial({
    uniforms:{},
    vertexShader:`varying vec3 worldPoint;
      void main(){worldPoint=(modelMatrix*vec4(position,1.)).xyz;
      gl_Position=projectionMatrix*viewMatrix*vec4(worldPoint,1.);}`,
    fragmentShader:`varying vec3 worldPoint;
      void main(){
        float dist=length(worldPoint-cameraPosition);
        vec3 deep=vec3(.033,.108,.162);
        vec3 hazy=vec3(.28,.49,.60);
        float wave=sin(worldPoint.x*.42+worldPoint.z*.76)*sin(worldPoint.z*1.08-worldPoint.x*.31);
        vec3 colour=mix(deep,hazy,smoothstep(100.,2000.,dist));
        gl_FragColor=vec4(colour+wave*.006*(1.-smoothstep(100.,650.,dist)),1.);
        #include <colorspace_fragment>
      }`,
  }));
  water.rotation.x=-Math.PI/2;
  water.position.set(width/2,-.3,depth/2);
  scene.add(water);

  function sample(x,z){
    const i=Math.max(0,Math.min(cols-1,Math.round(x/width*(cols-1))));
    const j=Math.max(0,Math.min(rows-1,Math.round(z/depth*(rows-1))));
    const height=elevation[j*cols+i];
    return height===-32768?null:height/100;
  }

  const streetLayer=new THREE.Group();
  const traceMaterials=new Map([
    ['public',new THREE.LineBasicMaterial({color:'#57edff'})],
    ['path',new THREE.LineBasicMaterial({color:'#ffd98a'})],
  ]);
  const pathTypes=new Set(['pedestrian','footway','cycleway','path','steps']);
  for(const trace of traces){
    const segments=[];
    let previous=null;
    for(const [x,z] of trace.xz){
      const height=sample(x,z);
      const point=height===null?null:[x,height+.42,z];
      if(previous&&point&&Math.abs(point[1]-previous[1])<3){
        segments.push(...previous,...point);
      }
      previous=point;
    }
    if(segments.length){
      const geometry=new THREE.BufferGeometry();
      geometry.setAttribute('position',new THREE.Float32BufferAttribute(segments,3));
      streetLayer.add(new THREE.LineSegments(geometry,traceMaterials.get(pathTypes.has(trace.type)?'path':'public')));
    }
  }
  streetLayer.visible=checkbox.checked;
  scene.add(streetLayer);

  function render(){renderer.render(scene,camera);}
  function resize(){
    const {width,height}=host.getBoundingClientRect();
    if(!width||!height)return;
    camera.aspect=width/height;
    camera.updateProjectionMatrix();
    renderer.setSize(width,height,false);
    render();
  }
  function setView(key){
    camera.position.fromArray(views[key].eye);
    controls.target.fromArray(views[key].target);
    controls.update();
    for(const button of buttons)button.setAttribute('aria-pressed',String(button.dataset.view===key));
    render();
  }
  for(const button of buttons)button.addEventListener('click',()=>setView(button.dataset.view));
  controls.addEventListener('change',render);
  checkbox.addEventListener('change',()=>{
    streetLayer.visible=checkbox.checked;
    status.textContent=checkbox.checked
      ? `${survey.tracedUniqueWayIds} mapped ways · cyan roads · gold paths`
      : 'Survey surface · 26 August 2026';
    render();
  });
  new ResizeObserver(resize).observe(host);
  setView('approach');
  resize();
  status.textContent='Survey surface · 26 August 2026';
}

start().catch(error=>{
  status.textContent=error.message;
  console.error(error);
});

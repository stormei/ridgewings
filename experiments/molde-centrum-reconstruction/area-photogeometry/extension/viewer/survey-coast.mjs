import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';

const host=document.querySelector('#scene');
const status=document.querySelector('#status');
const streets=document.querySelector('#streets');
const buttons=[...document.querySelectorAll('[data-view]')];
const params=new URLSearchParams(location.search);
const bundle=new URL('./bundle/',document.baseURI);
const views={
  "approach": {
    "eye": [
      1770,
      480,
      1480
    ],
    "target": [
      1010,
      25,
      754
    ],
    "fov": 52
  },
  "waterfront": {
    "eye": [
      1790,
      140,
      1090
    ],
    "target": [
      1508,
      22,
      741
    ],
    "fov": 47
  },
  "map": {
    "eye": [
      1000,
      2030,
      730
    ],
    "target": [
      975,
      0,
      600
    ],
    "fov": 47
  },
  "centre": {
    "eye": [
      664,
      149,
      1114
    ],
    "target": [
      418,
      12,
      721
    ],
    "fov": 47
  }
};

async function read(file){
  const response=await fetch(new URL(file,bundle));
  if(!response.ok)throw Error(`${file}: HTTP ${response.status}`);
  return response;
}
async function bounded(items,limit,task){
  let next=0;
  await Promise.all(Array.from({length:Math.min(limit,items.length)},async()=>{
    while(next<items.length)await task(items[next++]);
  }));
}

async function start(){
  const pilot=await read('pilot.json').then(response=>response.json());
  const renderer=new THREE.WebGLRenderer({antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
  host.append(renderer.domElement);
  const scene=new THREE.Scene();
  scene.background=new THREE.Color('#b2cddb');
  scene.fog=new THREE.Fog('#a8beca',1300,3200);
  const camera=new THREE.PerspectiveCamera(47,1,1,6000);
  const controls=new OrbitControls(camera,renderer.domElement);
  controls.minDistance=55;
  controls.maxDistance=2400;
  controls.maxPolarAngle=Math.PI*.485;

  const water=new THREE.Mesh(new THREE.PlaneGeometry(12000,12000),new THREE.ShaderMaterial({
    vertexShader:`varying vec3 p;
      void main(){p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader:`varying vec3 p;
      void main(){
        float d=length(p-cameraPosition);
        float ripple=sin(p.x*.43+p.z*.70)*sin(p.z*.99-p.x*.24);
        vec3 wave=mix(vec3(.025,.096,.153),vec3(.44,.61,.71),smoothstep(80.,3000.,d));
        gl_FragColor=vec4(wave+ripple*.008*(1.-smoothstep(100.,750.,d)),1.);
        #include <colorspace_fragment>
      }`,
  }));
  water.rotation.x=-Math.PI/2;
  water.position.set(600,-.35,500);
  scene.add(water);

  const span=pilot.tileSpan;
  const records=pilot.tiles.map(tile=>({...tile,base:null,detail:null,level:0}));
  const textureLoader=new THREE.TextureLoader();
  let loaded=0, ready=false, timer=null;
  let wanted=new Map();
  const issued=new Set();
  const failed=new Set();
  let drawn=false;

  function render(){
    renderer.render(scene,camera);
    drawn=true;
  }
  function setStatus(message){
    if(status.textContent!==message)status.textContent=message;
  }

  function gridMesh(tile,resource,step){
    const segments=(resource.count-1)/step;
    const geometry=new THREE.PlaneGeometry(span,span,segments,segments);
    geometry.rotateX(-Math.PI/2);
    geometry.translate(tile.x+span/2,0,tile.z+span/2);
    const positions=geometry.attributes.position;
    const {values,count}=resource;
    function sharedHeight(x,z){
      const interval=resource.count===51?1:4;
      // A 3 m knot sequence on all borders keeps neighbouring LODs aligned.
      const along=z===0||z===count-1?x:z;
      const lower=Math.floor(along/interval)*interval;
      const upper=Math.min(count-1,lower+interval);
      const isRow=z===0||z===count-1;
      const a=isRow?z*count+lower:lower*count+x;
      const b=isRow?z*count+upper:upper*count+x;
      return values[a]+(values[b]-values[a])*(along-lower)/interval;
    }
    for(let row=0;row<=segments;row++){
      for(let col=0;col<=segments;col++){
        const x=col*step,z=row*step;
        const border=x===0||z===0||x===count-1||z===count-1;
        const height=border?sharedHeight(x,z):values[z*count+x];
        positions.setY(row*(segments+1)+col,height/100);
      }
    }
    return new THREE.Mesh(geometry,resource.material);
  }
  async function load(tile,quality){
    const name=`${tile.id}-${quality}`;
    const [bytes,texture]=await Promise.all([
      read(name+'.i16').then(response=>response.arrayBuffer()),
      textureLoader.loadAsync(new URL(name+'.webp',bundle).href),
    ]);
    const count=quality==='base'?51:201;
    const values=new Int16Array(bytes);
    if(values.length!==count*count){
      texture.dispose();
      throw Error(`Wrong height grid size for ${name}`);
    }
    texture.colorSpace=THREE.SRGBColorSpace;
    texture.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
    return {values,count,material:new THREE.MeshBasicMaterial({map:texture,alphaTest:.45})};
  }
  function setLevel(tile,level){
    if(tile.mesh&&tile.level===level)return;
    if(tile.mesh){
      scene.remove(tile.mesh);
      tile.mesh.geometry.dispose();
    }
    tile.mesh=gridMesh(tile,level===0?tile.base:tile.detail,level===1?2:1);
    tile.level=level;
    scene.add(tile.mesh);
  }
  function release(tile){
    if(!tile.detail)return;
    setLevel(tile,0);
    tile.detail.material.map.dispose();
    tile.detail.material.dispose();
    tile.detail=null;
  }
  function pumpDetail(){
    for(const tile of wanted.keys()){
      if(issued.size>=3)break;
      if(tile.detail||issued.has(tile)||failed.has(tile))continue;
      issued.add(tile);
      void load(tile,'detail').then(detail=>{
        if(wanted.has(tile)){
          tile.detail=detail;
          setLevel(tile,wanted.get(tile));
        }else{
          detail.material.map.dispose();
          detail.material.dispose();
        }
      }).catch(error=>{
        failed.add(tile);
        console.warn('Survey detail unavailable, using base tile',error);
      }).finally(()=>{
        issued.delete(tile);
        render();
        pumpDetail();
      });
    }
  }
  function selectDetail(){
    if(!ready)return;
    const target=controls.target;
    const distance=camera.position.distanceTo(target);
    const byDistance=records.filter(tile=>tile.base).map(tile=>[
      tile,Math.hypot(tile.x+span/2-target.x,tile.z+span/2-target.z),
    ]).sort((a,b)=>a[1]-b[1]);
    const count=distance>1050?0:distance>650?8:12;
    wanted=new Map(byDistance.slice(0,count).map(([tile],i)=>[tile,distance<700&&i<5?2:1]));
    for(const tile of records){
      if(!wanted.has(tile))release(tile);
      else if(tile.detail)setLevel(tile,wanted.get(tile));
    }
    pumpDetail();
    render();
  }
  function queueDetail(){
    clearTimeout(timer);
    timer=setTimeout(selectDetail,170);
  }

  const paths=[];
  for(const trace of pilot.roads){
    let previous=null;
    for(const point of trace.points){
      if(previous&&point&&Math.abs(previous[1]-point[1])<3)paths.push(...previous,...point);
      previous=point;
    }
  }
  const pathGeometry=new THREE.BufferGeometry();
  pathGeometry.setAttribute('position',new THREE.Float32BufferAttribute(paths,3));
  const lines=new THREE.LineSegments(pathGeometry,new THREE.LineBasicMaterial({color:'#58efff'}));
  lines.visible=false;
  scene.add(lines);
  streets.addEventListener('change',()=>{
    lines.visible=streets.checked;
    setStatus(lines.visible?`${new Set(pilot.roads.map(road=>road.way)).size} mapped driving ways`:'Survey surface · 26 August 2026');
    render();
  });

  function setView(view){
    camera.position.fromArray(view.eye);
    controls.target.fromArray(view.target);
    camera.fov=view.fov;
    camera.updateProjectionMatrix();
    controls.update();
    render();
    queueDetail();
  }
  for(const button of buttons){
    button.addEventListener('click',()=>{
      setView(views[button.dataset.view]);
      for(const peer of buttons)peer.setAttribute('aria-pressed',String(button===peer));
    });
  }
  controls.addEventListener('change',()=>{render();queueDetail();});
  function resize(){
    const {width,height}=host.getBoundingClientRect();
    if(!width||!height)return;
    camera.aspect=width/height;
    camera.updateProjectionMatrix();
    renderer.setSize(width,height,false);
    render();
  }
  new ResizeObserver(resize).observe(host);
  setView(views.approach);
  resize();
  await bounded(records,6,async tile=>{
    try{
      tile.base=await load(tile,'base');
      setLevel(tile,0);
      loaded++;
      setStatus(`Loading survey · ${loaded}/${records.length} tiles`);
      render();
    }catch(error){console.error(error);}
  });
  ready=loaded===records.length;
  host.dataset.pilotReady=String(ready&&drawn);
  setStatus(ready?'Survey surface · 26 August 2026':`Survey incomplete · ${loaded}/${records.length} tiles`);
  queueDetail();

  if(params.has('bench')){
    window.pilotBench={setView,status:()=>({ready,loaded,detail:records.filter(t=>t.detail).length,
      pending:issued.size,triangles:renderer.info.render.triangles,draws:renderer.info.render.calls})};
  }
}

start().catch(error=>{
  status.textContent=error.message;
  console.error(error);
});

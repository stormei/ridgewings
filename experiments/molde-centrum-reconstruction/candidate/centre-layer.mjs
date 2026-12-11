import * as THREE from 'three';
import data from './centre-surfaces.json' with {type:'json'};

function pavingMaps() {
  const side = 384;
  const colour = new Uint8Array(side*side*4);
  const height = new Uint8Array(side*side*4);
  for (let y=0;y<side;y++) {
    const row = Math.floor(y/48);
    for (let x=0;x<side;x++) {
      const shifted = (x+(row%2)*48)%side;
      const block = Math.floor(shifted/96);
      const d = Math.min(shifted%96,95-shifted%96,y%48,47-y%48);
      const grain = ((Math.imul(x+31,73856093)^Math.imul(y+11,19349663))>>>0)%19-9;
      const tone = ((row*7+block*11)%17)-8;
      const value = d<2 ? 85+grain : 139+tone+grain+Math.min(d,8);
      const i = (y*side+x)*4;
      colour.set([value+4,value+2,value,255],i);
      const h=d<2?65:d<4?155:184+grain;
      height.set([h,h,h,255],i);
    }
  }
  return [colour,height].map((pixels,index)=>{
    const tex=new THREE.DataTexture(pixels,side,side);
    tex.colorSpace=index===0?THREE.SRGBColorSpace:THREE.NoColorSpace;
    tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
    tex.magFilter=THREE.LinearFilter;
    tex.minFilter=THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps=true;
    tex.needsUpdate=true;
    return tex;
  });
}

function assemble(ringsList, offset, metresPerTile, sampleHeight, material) {
  const vertices=[],uv=[],indices=[],lookup=new Map();
  function index(point) {
    const key=point.x+','+point.y;
    if(!lookup.has(key)){
      lookup.set(key,vertices.length/3);
      vertices.push(point.x,0,point.y);
      uv.push(point.x/metresPerTile,point.y/metresPerTile);
    }
    return lookup.get(key);
  }
  for(const rings of ringsList){
    const [outline,...holes]=rings.map(ring=>ring.map(([x,z])=>new THREE.Vector2(x,z)));
    const faces=THREE.ShapeUtils.triangulateShape(outline,holes);
    const all=[...outline,...holes.flat()];
    for(const face of faces){
      const points=face.map(i=>all[i]);
      const area=THREE.ShapeUtils.area(points);
      if(Math.abs(area)<.0001)continue;
      if(area>0)points.reverse();
      indices.push(...points.map(index));
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(indices);
  const mesh=new THREE.Mesh(g,material);
  mesh.frustumCulled=false;
  mesh.visible=false;
  mesh.receiveShadow=true;
  function ground(){
    const position=g.attributes.position;
    let found=0,changed=false;
    for(let i=0;i<position.count;i++){
      const y=sampleHeight(position.getX(i),position.getZ(i));
      if(!Number.isFinite(y))continue;
      found++;
      if(Math.abs(position.getY(i)-(y+offset))>.004){
        position.setY(i,y+offset);
        changed=true;
      }
    }
    mesh.visible=found===position.count;
    if(changed){position.needsUpdate=true;g.computeVertexNormals();}
  }
  return {mesh,ground};
}

export function createCentrumSurfaceLayer(scene,sampleHeight){
  const loader=new THREE.TextureLoader();
  const asphalt=loader.load('/textures/runway/clean_asphalt_diff_1k.jpg');
  asphalt.colorSpace=THREE.SRGBColorSpace;
  asphalt.wrapS=asphalt.wrapT=THREE.RepeatWrapping;
  asphalt.anisotropy=4;
  const [paving,bump]=pavingMaps();
  const definitions={
    asphalt:[.033,4,{map:asphalt,color:0xa3a5a7,roughness:.93}],
    paving:[.057,2.4,{map:paving,bumpMap:bump,bumpScale:.025,color:0xc2bdb5,roughness:.91}],
    concrete:[.043,4,{map:asphalt,color:0xb2aba1,roughness:.89}],
    grass:[.022,9,{map:asphalt,color:0x648251,roughness:1}],
    paint:[.044,4,{color:0xdbdad2,roughness:.82}]
  };
  const root=new THREE.Group();
  root.name='Molde centrum fit · streets and paving';
  scene.add(root);
  const parts=Object.entries(definitions).map(([name,[offset,tile,m]])=>{
    const part=assemble(data[name],offset,tile,sampleHeight,new THREE.MeshStandardMaterial(m));
    part.mesh.name=name;
    root.add(part.mesh);
    return part;
  });
  let next=0;
  return {
    update(time,camera){
      const near=Math.hypot(camera.x+5480,camera.z-1000)<2600;
      root.visible=near;
      if(!near||time<next)return;
      next=time+2.7;
      parts.forEach(p=>p.ground());
    },
    dispose(){
      root.removeFromParent();
      for(const {mesh} of parts){mesh.geometry.dispose();mesh.material.dispose();}
      asphalt.dispose();paving.dispose();bump.dispose();
    }
  };
}

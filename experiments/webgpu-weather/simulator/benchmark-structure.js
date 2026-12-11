// Track original scenery while ignoring disposable optimization proxies.
// A streamed geometry replacement invalidates the comparison, even when the
// aircraft remains stationary. Called once per second in the static fixture.
export function benchmarkStructure(scene){
 let hash=2166136261,count=0;
 const add=value=>{hash=Math.imul(hash^(value|0),16777619)>>>0;};
 scene.traverse(object=>{
  if(!object.isMesh||object.isBatchedMesh||object.userData.vesselInstanceProxy)return;
  count++;add(object.id);add(object.geometry.id);
  const materials=Array.isArray(object.material)?object.material:[object.material];
  add(materials.length);for(const material of materials)add(material.id);
 });
 return `${count}:${hash}`;
}

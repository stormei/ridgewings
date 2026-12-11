const common=['rawLightCache','sharedTerrainUniforms','stableShaders'];
const moldeArcus=['mirroredBatch','dynamicBatch','terrainCull','singleDrawBatch','selectiveBatchUpdates'];
// Benchmark URLs specify their own candidates. Normal flight receives only the
// checked defaults; the unmodified WebGL simulator does not import this module.
export function applyPerformanceDefaults(input){
 const url=new URL(input.href),params=url.searchParams;
 if(params.get('optimizations')==='0'){
  for(const name of [...common,...moldeArcus])params.delete(name);
  return url;
 }
 if(params.has('bench')||params.has('compare'))return url;
 const flags=[...common];
 if(params.get('location')==='molde'&&params.get('aircraft')==='arcus')flags.push(...moldeArcus);
 for(const name of flags)if(!params.has(name))params.set(name,'1');
 return url;
}

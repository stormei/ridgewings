// Alpha-rename only Three's private vertex temporaries. Their generated global
// indices can differ across otherwise identical programs. Shader arithmetic,
// bindings, entry points and vertex/fragment interface names are untouched.
export function stableVertexIdentifiers(code){
 if(!code||code.includes('webgpuStableVertexVar'))return code;
 const names=new Map();
 for(const match of code.matchAll(/var<private>\s+(VERTEX_nodeVar\d+)\s*:/g))if(!names.has(match[1]))names.set(match[1],'webgpuStableVertexVar'+names.size);
 return code.replace(/\bVERTEX_nodeVar\d+\b/g,(name,offset)=>code[offset-1]==='.'?name:names.get(name)??name);
}
export function stableShaderBuilder(builder){
 const buildCode=builder.buildCode;
 builder.buildCode=function(...args){const result=buildCode.apply(this,args);const pair=stableShaderIdentifiers(stableVertexIdentifiers(this.vertexShader),this.fragmentShader);this.vertexShader=pair.vertex;this.fragmentShader=pair.fragment;return result;};
 return builder;
}

// Uniform field names and stage-private temporaries contain global node IDs.
// Rename them together in both stages, preserving every binding/location and
// every expression. A shared map keeps vertex/fragment interface references
// consistent. Explicit application names are outside these generated families.
export function stableShaderIdentifiers(vertex,fragment){
 const pattern=/\b(?:(?:VERTEX|FRAGMENT)_)?node(?:Var|Const|Uniform|Varying)\d+\b/g;
 if(/\brwStable(?:(?:VERTEX|FRAGMENT)?(?:Var|Const|Uniform|Varying)|Material)\d+\b/.test((vertex??'')+(fragment??'')))return {vertex,fragment};
 const names=new Map(),counts=new Map(),materials=new Map();
 const rename=code=>code?.replace(/\bportedMaterial(\d+)(Struct)?\b/g,(_,id,suffix)=>{
  if(!materials.has(id))materials.set(id,materials.size);
  return 'rwStableMaterial'+materials.get(id)+(suffix??'');
 }).replace(pattern,name=>{
  if(!names.has(name)){
   const family=name.replace(/node|\d+|_/g,''),index=counts.get(family)??0;
   counts.set(family,index+1);names.set(name,'rwStable'+family+index);
  }
  return names.get(name);
 });
 return {vertex:rename(vertex),fragment:rename(fragment)};
}

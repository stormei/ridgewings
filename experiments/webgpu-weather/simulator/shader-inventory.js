export function shaderInventory(renderer){
 const stages={};
 for(const stage of ['vertex','fragment']){
  const programs=[...renderer._pipelines.programs[stage].keys()],lengths=new Map();let pair=null;
  for(const code of programs){const previous=lengths.get(code.length);if(previous&&(!pair||code.length>pair[0].length))pair=[previous,code];else lengths.set(code.length,code);}
  const differences=[];
  if(pair){const a=pair[0].split('\n'),b=pair[1].split('\n');for(let i=0;i<Math.max(a.length,b.length)&&differences.length<12;i++)if(a[i]!==b[i])differences.push({line:i+1,a:a[i],b:b[i]});}
  const normalize=code=>{const names=new Map();return code.replace(/\b(?:(?:VERTEX|FRAGMENT)_)?node(?:Var|Const|Uniform)\d+\b/g,name=>{if(!names.has(name))names.set(name,'generatedIdentifier'+names.size);return names.get(name);});};
  stages[stage]={count:programs.length,generatedNameEquivalentPrograms:new Set(programs.map(normalize)).size,comparedBytes:pair?.[0].length,differences};
 }
 return stages;
}

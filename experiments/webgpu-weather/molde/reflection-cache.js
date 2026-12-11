// A wave normal changes the lookup into a reflection, not the reflected scene.
// Reuse only stationary, unchanged captures; camera/scene changes refresh them.
export function createReflectionCache(){
 let saved=null;const stats={captures:0,reused:0};
 const matches=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
 return {stats,needsCapture(world,projection,revision,dynamic=false){
  const valid=!dynamic&&saved&&saved.revision===revision&&matches(saved.world,world)&&matches(saved.projection,projection);
  if(valid){stats.reused++;return false;}return true;
 },commit(world,projection,revision){saved={world:Array.from(world),projection:Array.from(projection),revision};stats.captures++;},invalidate(){saved=null;}};
}

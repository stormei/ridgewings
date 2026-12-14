// Append only after the unmodified comparison frames are captured.
await p.evaluate(()=>{
 const c=window.rig.camera;
 const original=c.position.x;
 let i=0;
 function step(){c.position.x=original+.025*Math.sin(++i*Math.PI/90);if(i<200)requestAnimationFrame(step)}
 requestAnimationFrame(step);
});
await timing(10);
const moving=[];
for(let i=0;i<3;i++){moving.push(await timing(60));save('moving',moving)}

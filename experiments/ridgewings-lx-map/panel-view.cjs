const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const cwd=path.resolve(__dirname,'../../tmp/lx-run'),dir=process.env.LX_OUTPUT;
const read=n=>fs.readFileSync(path.join(cwd,'lab',n+'.cjs'),'utf8');
const view=read('probe').split('const res={points:')[0].replace('4197','4198')+ '\n'+fs.readFileSync(__dirname+'/movement.cjs','utf8')+'\n}finally{await b.close()}\n})().catch(e=>{console.error(e);process.exitCode=1})';
const compare=read('compare').split(' const images=[];')[0]+'\n})().catch(e=>{console.error(e);process.exitCode=1})';
for(const [name,code,args] of [['view',view,['view',dir]],['compare',compare,[dir]]]){
 const script=path.join(dir,name+'.cjs');fs.writeFileSync(script,code);
 execFileSync(process.execPath,[script,...args],{cwd,stdio:'inherit'});
}

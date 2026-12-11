import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const cwd=fileURLToPath(new URL('.',import.meta.url));
const vite=fileURLToPath(new URL('../../node_modules/vite/bin/vite.js',import.meta.url));
const children=[];let stopping=false;
function stop(code=0){if(stopping)return;stopping=true;for(const child of children)child.kill('SIGTERM');process.exitCode=code;}
for(const config of ['baseline.config.js','vite.config.js']){
 const child=spawn(process.execPath,[vite,'--config',config],{cwd,stdio:'inherit'});children.push(child);
 child.on('error',error=>{console.error(error.message);stop(1);});
 child.on('exit',(code,signal)=>{if(!stopping)stop(code|| (signal?1:0));});
}
process.on('SIGINT',()=>stop());process.on('SIGTERM',()=>stop());
console.log('Isolated weather lab: http://127.0.0.1:4185/ — Ctrl+C stops both servers.');

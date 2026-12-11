import fs from 'node:fs';
import path from 'node:path';

const stage=fs.realpathSync(process.argv[2]);
if(!stage.startsWith('/private/tmp/molde-centrum.')||!fs.existsSync(path.join(stage,'.aro-disposable'))){
  throw Error('The Molde extension must be installed into a marked disposable preview');
}
const target=path.join(stage,'moldegard-survey');
fs.mkdirSync(target,{recursive:true});
fs.cpSync(new URL('./viewer/',import.meta.url),target,{recursive:true});
console.log(target);

import {mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const output=fileURLToPath(new URL('./molde/weather-reference/',import.meta.url));
export const weatherReferencePlugin={name:'test-weather-reference-export',configureServer(server){server.middlewares.use(async(req,res,next)=>{
 const name=req.url?.match(/^\/__weather-reference\/(weather|shape|detail|turbulence|calibration)$/)?.[1];if(req.method!=='POST'||!name)return next();
 try{const chunks=[];let bytes=0;for await(const chunk of req){bytes+=chunk.length;if(bytes>10*1024*1024)throw Error('Reference exceeds limit');chunks.push(chunk);}await mkdir(output,{recursive:true});await writeFile(output+name+(name==='calibration'?'.json':'.bin'),Buffer.concat(chunks));res.end('saved');}catch(error){res.statusCode=400;res.end(error.message);}
 });}};

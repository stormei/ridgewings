import {fileURLToPath} from 'node:url';
const game=fileURLToPath(new URL('../../src/app/game.js',import.meta.url)),performanceFile=fileURLToPath(new URL('../../src/flight/flight-performance.js',import.meta.url));
// Instrument only the separate reference server. Gameplay/graphics remain the
// original WebGL implementation; no root source files are modified.
export const baselineBenchmark={name:'webgl-tow-benchmark',transform(source,id){
 const file=id.split('?')[0];
 if(file===performanceFile)return source.replace('panel.textContent=`FLIGHT PERFORMANCE',"const history=JSON.parse(canvas.dataset.flightPerformanceHistory||'[]');history.push({...s,at:performance.now(),phase:canvas.dataset.runwayBenchmark||'warmup',tow:canvas.dataset.aerotow?JSON.parse(canvas.dataset.aerotow):null,renderScale:canvas.dataset.renderScale,width:canvas.width,height:canvas.height});canvas.dataset.flightPerformanceHistory=JSON.stringify(history.slice(-30));panel.textContent=`FLIGHT PERFORMANCE");
 if(file!==game)return;
 const marker='function animate(now){';if(!source.includes(marker))throw Error('WebGL benchmark animate marker changed');
 return source.replace(marker,`let referenceTowBenchmarkStarted=false;
function animate(now){if(new URLSearchParams(location.search).get('bench')==='tow'&&!referenceTowBenchmarkStarted&&ready&&fdm&&!document.hidden){referenceTowBenchmarkStarted=true;setTimeout(()=>prepareRunwayTow().then(()=>{canvas.dataset.runwayBenchmark='ready';setTimeout(()=>{if(!runtimeDisposed&&aerotow?.waiting){aerotow.start();canvas.dataset.runwayBenchmark='moving';}},10000);}),30000);}`);
}};

import {setSelectiveBatchUpdatesEnabled,selectiveBatchUpdatesEnabled} from './dynamic-batch-updates.js';
import {shaderInventory} from './shader-inventory.js';
import {setRawLightCacheEnabled,rawLightCacheEnabled} from './raw-light-cache.js';
import {createComparisonSequence} from './comparison-sequence.js';
import {installBindingValidation} from './binding-validation.js';
import {installUniformUploads} from './uniform-upload.js';
import {setSingleDrawEnabled,singleDrawEnabled} from './single-draw-batch.js';
import {setAircraftBatchesEnabled,aircraftBatchesEnabled,setLocalMatricesEnabled,localMatricesEnabled} from './aircraft-batches.js';
import {installTerrainUniformSharing} from './terrain-uniform-sharing.js';
// Available only through compare=1. Normal simulator menus are unchanged.
export function createComparisonControls(renderer,params){
 const panel=document.createElement('aside');panel.id='webgpu-comparison-controls';panel.style.cssText='position:fixed;right:12px;bottom:36px;z-index:23000;background:#10212be8;color:white;padding:12px;font:12px system-ui;border-radius:8px;display:grid;gap:7px';
 panel.addEventListener('keydown',event=>event.stopPropagation());panel.addEventListener('keyup',event=>event.stopPropagation());
 const title=document.createElement('strong');title.textContent='WebGPU comparison';panel.append(title);if(params.get('bench')==='static'){const note=document.createElement('small');note.textContent=params.has('benchmarkRigidMotion')?'Animated airframe transform + wing flex · diagnostic, not flight FPS':params.has('benchmarkFlex')?'Fixed pose + animated wing flex · rendering diagnostic, not flight FPS':'Fixed pose · rendering diagnostic, not flight FPS';panel.append(note);}
 renderer.comparisonCameraMotion=params.has('cameraMotion');renderer.comparisonDesiredLateSky=params.has('lateSky');
 const controls={};
 function variant(){renderer.domElement.dataset.performanceVariant=`B${+controls.batch.checked} H${+controls.local.checked} A${+controls.selective.checked} U${+controls.urban.checked} V${+controls.vessels.checked} T${+controls.terrain.checked} D${controls.draw?+controls.draw.checked:'-'} L${+controls.lights.checked} F${+controls.validation.checked} C${+controls.upload.checked} S${+controls.sky.checked} M${+controls.motion.checked}`;}
 function checkbox(key,label,value,change){const row=document.createElement('label'),input=document.createElement('input');input.type='checkbox';input.id='compare-'+key;input.checked=value;row.append(input,document.createTextNode(' '+label));panel.append(row);controls[key]=input;input.onchange=()=>{change(input.checked);variant();};return input;}
 checkbox('batch','Opaque geometry batches',aircraftBatchesEnabled(),setAircraftBatchesEnabled);
 if(params.has('singleDrawBatch'))checkbox('draw','One draw per material',singleDrawEnabled(),setSingleDrawEnabled);
 checkbox('local','Use local component matrices',localMatricesEnabled(),setLocalMatricesEnabled);
 checkbox('selective','Update only deformed vertex data',selectiveBatchUpdatesEnabled(),setSelectiveBatchUpdatesEnabled);
 checkbox('urban','Batch streamed city cells',!!renderer.urbanBatch,value=>{renderer.urbanBatch=value;if(!value){for(const batch of renderer.sceneryBatches.values())batch.dispose();renderer.sceneryBatches.clear();renderer.domElement.dataset.urbanBatchedCells='0';}});
 checkbox('vessels','Instance identical vessel meshes',!!renderer.vesselInstancesEnabled,value=>{renderer.vesselInstancesEnabled=value;});
 checkbox('terrain','Reuse matching terrain uniforms',!!renderer.terrainUniformSharing,value=>{if(value&&!renderer.terrainUniformSharing)renderer.terrainUniformSharing=installTerrainUniformSharing(renderer);else if(!value&&renderer.terrainUniformSharing){renderer.terrainUniformSharing.dispose();renderer.terrainUniformSharing=null;renderer.domElement.dataset.terrainUniformSharing='disabled';}});
 checkbox('lights','Reuse raw-light snapshots within a pass',rawLightCacheEnabled(),setRawLightCacheEnabled);
 checkbox('validation','Cache binding version checks',!!renderer.bindingValidation,value=>{if(value&&!renderer.bindingValidation)renderer.bindingValidation=installBindingValidation(renderer);else if(!value&&renderer.bindingValidation){renderer.bindingValidation.dispose();renderer.bindingValidation=null;}});
 checkbox('upload','Combine uniform buffer uploads',!!renderer.uniformUploadStats,value=>{if(value&&!renderer.uniformUploadStats)renderer.uniformUploadStats=installUniformUploads(renderer);else if(!value&&renderer.uniformUploadStats){renderer.uniformUploadStats.dispose();renderer.uniformUploadStats=null;}});
 checkbox('sky','Skip hidden sky shading',renderer.comparisonDesiredLateSky,value=>{renderer.comparisonDesiredLateSky=value;renderer.lateBackgroundController?.setEnabled(value);});
 checkbox('motion','Move comparison camera',renderer.comparisonCameraMotion,value=>{renderer.comparisonCameraMotion=value;});
 if(params.get('batch')==='0'){controls.batch.checked=false;controls.batch.disabled=true;}
 const inventory=document.createElement('button');inventory.textContent='Capture draw breakdown';inventory.onclick=()=>{renderer.requestDrawInventory=true;};panel.append(inventory);
 const cpu=document.createElement('button');cpu.textContent='Profile one frame';cpu.onclick=()=>{renderer.requestFrameProfile=true;};panel.append(cpu);
 const shaders=document.createElement('button');shaders.textContent='Capture shader cache';shaders.onclick=()=>{renderer.domElement.dataset.shaderInventory=JSON.stringify(shaderInventory(renderer));};panel.append(shaders);
 variant();const sequence=params.get('bench')==='static'?createComparisonSequence(renderer,panel,controls):null;for(const button of panel.querySelectorAll('button'))button.style.cssText='margin:0;padding:7px 10px;min-height:0;font:12px/1.25 system-ui;box-shadow:none';document.body.append(panel);return {dispose(){sequence?.dispose();panel.remove();}};
}

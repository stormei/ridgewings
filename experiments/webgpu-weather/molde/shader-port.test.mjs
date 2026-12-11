import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {compilePortProgram,portSurfaceHooks,portRawMaterial} from './shader-port.js';
import {applyArcusPanelSurface} from '../../../src/aircraft/arcus/arcus-panel-surface.js';
import {applyArcusSidewallSurface} from '../../../src/aircraft/arcus/arcus-sidewall-surface.js';
import {applyArcusHardwareSurface} from '../../../src/aircraft/arcus/arcus-hardware-surface.js';
import {createArcusSurfacePass} from '../../../src/aircraft/arcus/arcus-surface-textures.js';
import {finishArcusExterior,refineArcusExteriorCanopy} from '../../../src/aircraft/arcus/arcus-exterior-finish.js';
import {createCanopyCues} from '../../../src/rendering/cockpit/canopy-cues.js';
import {createExteriorCanopyMaterial} from '../../../src/aircraft/aircraft-exterior.js';

// Execute the generated TSL callbacks, including sampler helper calls. This
// catches runtime translator failures which a Vite build cannot exercise.
function graph(root){const builder=new T.NodeBuilder(new T.Mesh(new T.BoxGeometry(),new T.MeshPhysicalNodeMaterial()),null,null);builder.addStack();const seen=new Set(),assignments=[];function visit(node){if(seen.has(node))return;seen.add(node);if(node.isShaderCallNodeInternal&&node.shaderNode.jsFunc.name==='wrapped'){const layout=node.shaderNode.layout;node.shaderNode.layout=null;try{visit(node.getOutputNode(builder));}finally{node.shaderNode.layout=layout;}}if(node.isAssignNode)assignments.push(node.targetNode);for(const child of node.getChildren())visit(child);}visit(root);builder.removeStack();return {seen,assignments};}

test('comma uniforms and mutable locals do not generate writes into input uniforms',()=>{
 const p=compilePortProgram('uniform float a,b;vec2 shade(){float x=a,y=b;x*=2.;y=-.00012*y;return vec2(x,y);}',{a:{value:1},b:{value:2}});
 assert.ok(p.a&&p.b);const {assignments}=graph(p.shade());assert.equal(assignments.length,2);assert.ok(assignments.every(node=>node.isVarNode));
});
test('texture parameters, explicit LODs and returned structs produce valid TSL graphs',()=>{
 const p=compilePortProgram('uniform sampler2D image;vec4 tap(sampler2D source,vec2 q){return texture2DLodEXT(source,q,1.); }struct Sample {vec4 colour;float weight;};Sample shade(){Sample result;result.colour=tap(image,vec2(.5));result.weight=.3;return result;}',{image:{value:new T.Texture()}});
 assert.ok(graph(p.shade()).seen.size>10);
});
const tile=new T.Texture();
for(const [name,finish] of [
 ['gelcoat/contact atlas',m=>{m.name='Arcus | polished white gelcoat';finishArcusExterior(m);createArcusSurfacePass(tile,tile).apply(m);}],
 ['carbon panel/apertures',m=>{const carbon=new T.Texture();carbon.userData.arcusCarbon=true;m.userData.arcusAsiPanelMatrix=new T.Matrix4();applyArcusPanelSurface(m,{vinylTexture:tile,referencePaint:carbon,instrumentLayout:[{x:0,y:.151,z:2.834,r:.041}]});}],
 ['sidewall contact and grain',m=>applyArcusSidewallSurface(m,tile)],
 ['cloth finish',m=>applyArcusHardwareSurface(m,tile,'cloth')],
 ['steel finish',m=>applyArcusHardwareSurface(m,tile,'steel')],
 ['bellows relief',m=>applyArcusHardwareSurface(m,tile,'bellows')],
 ['exterior acrylic',m=>{m.copy(createExteriorCanopyMaterial(new T.CubeTexture()));const source=createExteriorCanopyMaterial(new T.CubeTexture());m.onBeforeCompile=source.onBeforeCompile;refineArcusExteriorCanopy(m);}]
])test(`source shader callbacks survive the ${name} port`,()=>{const source=new T.MeshPhysicalMaterial({map:tile}),node=new T.MeshPhysicalNodeMaterial();finish(source);portSurfaceHooks(source,node);assert.ok(node.userData.shaderPort.code.length>100);assert.ok(graph(node.colorNode).seen.size>10);});

test('the original interior acrylic shader translates with its wear and optical functions',()=>{
 const source=createCanopyCues({roughness:tile,perimeter:tile,skyReflection:new T.CubeTexture(),nativeCanopyUv:true,staticCockpit:true});const node=portRawMaterial(source);assert.ok(node.isNodeMaterial);assert.ok(graph(node.fragmentNode).seen.size>10);
});

test('Molde terrain retains the production surface relief and distance grade',async()=>{const {createMoldeTerrainSource}=await import('./terrain-source.js');const source=createMoldeTerrainSource(new T.MeshStandardMaterial({map:tile,emissive:0x363a38,emissiveMap:tile,emissiveIntensity:.16,roughness:.9}),1.08),node=new T.MeshStandardNodeMaterial();portSurfaceHooks(source,node);assert.ok(node.userData.shaderPort.code.includes('horizonAerial'));assert.ok(graph(node.colorNode).seen.size>10);});

test('new unsupported hook stages fail instead of silently losing an effect',()=>{const source=new T.MeshStandardMaterial();source.name='unported future material';source.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <future_fragment>','custom effect');};assert.throws(()=>portSurfaceHooks(source,new T.MeshStandardNodeMaterial()),/Shader port has no stage/);});

test('GLSL vec3 uniforms backed by Three Color use RGB uniform bindings',()=>{const program=compilePortProgram('uniform vec3 pigment;vec3 shade(){return pigment;}',{pigment:{value:new T.Color(.1,.2,.3)}});assert.equal(program.pigment.uniformType,'color');assert.ok(graph(program.shade()).seen.size>0);});

// Exercise both branch returns through the generated graph; the wrapper lowers
// them to guarded assignments instead of an unsupported inline shader Return.
test('conditional texture helper returns remain local and array uniforms avoid separate buffers',()=>{
 const p=compilePortProgram('uniform sampler2D image;uniform vec3 poses[2];vec4 tap(vec2 q){if(q.x<0.)return vec4(0.);return texture2D(image,q);}vec4 shade(){return tap(poses[0].xy);}',{image:{value:new T.Texture()},poses:{value:[new T.Vector3(),new T.Vector3()]}});
 const {seen,assignments}=graph(p.shade());assert.ok([...seen].some(n=>n.constructor.name==='ConditionalNode'));assert.ok([...seen].some(n=>n.isVarNode));assert.ok(!p.poses.isBufferNode);
});

test('constant arithmetic preserves GLSL parentheses in dielectric Fresnel calculations',()=>{
 const p=compilePortProgram('float shade(){return pow((1.49-1.)/(1.49+1.),2.);}',{});const {seen}=graph(p.shade());
 assert.ok([...seen].some(n=>typeof n.value==='number'&&Math.abs(n.value-(1.49-1)/(1.49+1))<1e-12));
});

test('sampler clones follow live FFT and reflection texture uniforms',()=>{const first=new T.Texture(),second=new T.Texture(),slot={value:first};const p=compilePortProgram('uniform sampler2D image;vec4 shade(){return texture2D(image,vec2(.5));}',{image:slot});const clone=p.image.sample([.5,.5]);assert.equal(clone.value,first);slot.value=second;assert.equal(clone.value,second);});

test('the production FFT evolution, butterfly and moment kernels translate',async()=>{
 const {WaveSimulation}=await import('../../../src/scenery/water/WaveSimulation.ts');const simulation=new WaveSimulation();
 try{for(const key of ['evolve','butterfly','moments']){const node=portRawMaterial(simulation[key]);assert.ok(graph(node.fragmentNode).seen.size>10,key);}}finally{simulation.dispose();}
});

test('complex multiply helpers cannot shadow scalar TSL multiplication',()=>{const p=compilePortProgram('vec2 mul(vec2 a,vec2 b){return vec2(a.x*b.x-a.y*b.y,a.x*b.y+a.y*b.x);}float shade(){return 9.81*length(mul(vec2(1.,0.),vec2(0.,1.)));}',{});assert.ok(graph(p.shade()).seen.size>8);assert.ok(p.portComplexMultiply);assert.equal(p.mul,undefined);});

test('full-screen kernels preserve early output returns',()=>{const source=new T.ShaderMaterial({vertexShader:'void main(){gl_Position=vec4(position,1.);}',fragmentShader:'void main(){if(gl_FragCoord.x<.5){gl_FragColor=vec4(1.);return;}gl_FragColor=vec4(0.);}'});assert.ok(graph(portRawMaterial(source).fragmentNode).seen.size>5);});


test('the original HDR sun glare and metering shader translates before final tone mapping',async()=>{
 const {createSunGlare}=await import('../../../src/rendering/clouds/sun-glare.js');const glare=createSunGlare();
 const fragmentShader=glare.fragmentShader.replace(/#include <(?:tonemapping_fragment|colorspace_fragment)>/g,'');
 const node=portRawMaterial(new T.ShaderMaterial({uniforms:glare.outputUniforms,vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader}));
 assert.ok(graph(node.fragmentNode).seen.size>100);glare.dispose();
});

test('GPU source adapters leave the original WebGL water and optics available to the baseline',async()=>{
 const {readFile}=await import('node:fs/promises'),{fileURLToPath}=await import('node:url'),{portWaterSource}=await import('../water-port-transform.js');
 for(const name of ['src/rendering/clouds/sun-glare.js','src/scenery/water/WaveSimulation.ts','src/scenery/water/LabWaveField.js']){
  const url=new URL('../../../'+name,import.meta.url),source=await readFile(url,'utf8'),ported=portWaterSource(source,fileURLToPath(url)).code;
  assert.ok(source.includes('WebGLRenderTarget'));assert.doesNotMatch(ported,/new\s+THREE\.WebGLRenderTarget/);assert.ok(ported.includes('NativeFftMaterial'));
 }
 assert.equal(portWaterSource('unchanged','/unrelated/scene.js'),undefined);
});

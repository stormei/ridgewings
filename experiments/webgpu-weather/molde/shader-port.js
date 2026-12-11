import {waterSunGlitter,worldDirectionInView} from './sun-glitter.js';
import {GEOMETRIC_SLOPE_VARIANCE} from './sun-physics.js';
import * as T from 'three/webgpu';
import * as N from 'three/tsl';
import Transpiler from 'three/addons/transpiler/Transpiler.js';
import GLSLDecoder from 'three/addons/transpiler/GLSLDecoder.js';
import TSLEncoder from 'three/addons/transpiler/TSLEncoder.js';

// Feed the original hooks a shader skeleton, then translate their arithmetic
// into TSL. No GLSL reaches the renderer and no onBeforeCompile hook is dropped.
const vertexStages=['beginnormal_vertex','defaultnormal_vertex','begin_vertex','project_vertex'];
const fragmentStages=['clipping_planes_fragment','map_fragment','color_fragment','alphamap_fragment','roughnessmap_fragment','metalnessmap_fragment','normal_fragment_begin','normal_fragment_maps','clearcoat_normal_fragment_begin','clearcoat_normal_fragment_maps','emissivemap_fragment','lights_physical_fragment','lights_fragment_begin','lights_fragment_maps','lights_fragment_end','aomap_fragment','opaque_fragment','fog_fragment'];
const skeleton=stages=>`void main() {\n${stages.map(s=>`#include <${s}>`).join('\n')}\n}`;
export function captureMaterialHooks(source){
 class ShaderText extends String{replace(search,replacement){if(typeof search==='string'&&/^#include <\w+>$/.test(search)&&!this.includes(search))throw Error(`Shader port has no stage ${search}: ${source.name}`);return super.replace(search,replacement);}}
 const text={vertexShader:skeleton(vertexStages),fragmentShader:skeleton(fragmentStages)},shader={uniforms:{}};
 for(const key of ['vertexShader','fragmentShader'])Object.defineProperty(shader,key,{get:()=>new ShaderText(text[key]),set:value=>text[key]=String(value)});
 source.onBeforeCompile.call(source,shader);return {uniforms:shader.uniforms,vertexShader:text.vertexShader,fragmentShader:text.fragmentShader};
}
function preprocess(code,source){
 const flags={USE_MAP:!!source.map,USE_CLEARCOAT:source.clearcoat>0,USE_SHEEN:source.sheen>0,USE_NORMALMAP:!!source.normalMap,USE_AOMAP:!!source.aoMap,USE_ENVMAP:!!source.envMap,USE_FOG:source.fog!==false,FOG_EXP2:true};let active=true,stack=[];
 return code.split('\n').filter(line=>{let m;if(m=line.match(/^\s*#if(n?)def\s+(\w+)/)){stack.push({parent:active,test:m[1]?!flags[m[2]]:!!flags[m[2]]});active=active&&stack.at(-1).test;return false;}if(/^\s*#else/.test(line)){const top=stack.at(-1);active=top.parent&&!top.test;return false;}if(/^\s*#endif/.test(line)){active=stack.pop().parent;return false;}return active;}).join('\n');
}
function split(code){const match=code.match(/void\s+main\s*\(\s*\)\s*\{/);if(!match)throw Error('Shader port requires a main function');return {header:code.slice(0,match.index),body:code.slice(match.index+match[0].length).replace(/}\s*$/,'')};}
function declarations(header,qualifier){const result=[];for(const m of header.matchAll(new RegExp(`\\b${qualifier}\\s+(\\w+)\\s+([^;]+);`,'g')))for(const name of m[2].split(','))result.push({type:m[1],name:name.trim()});return result;}
function cleanHeader(header){return header.replace(/\b(?:varying|attribute)\s+\w+\s+[^;]+;/g,'');}
function program(header,body,fields,name){return `${header}\nstruct ${name}Result {${fields.map(([type,key])=>`${type} ${key};`).join('')}};\n${name}Result ${name}(){${body}\n${name}Result result;${fields.map(([,key,expression])=>`result.${key}=${expression??key};`).join('\n')}return result;}`;}
export function compilePortProgram(code,uniforms,bindings={}){
 class PortEncoder extends TSLEncoder{
 addImport(name){if(bindings.__functions?.[name])this.imports.add(name);else super.addImport(name);}
 // Lower early returns to a guarded result variable. Inline TSL functions cannot
 // emit native returns inside If/Loop; native functions cannot capture uniforms.
 // Declarations stay in their original scope; subsequent mutations are guarded.
 emitFunction(node){
  const previous=this.returnContext;let returns=0;const seen=new Set();const visit=value=>{if(!value||typeof value!=='object'||seen.has(value))return;seen.add(value);if(value.isReturn)returns++;for(const [key,child] of Object.entries(value))if(key!=='parent'&&key!=='linker')Array.isArray(child)?child.forEach(visit):visit(child);};visit(node.body);
  this.returnContext=returns>1&&/^(?:float|int|uint|bool|[biu]?vec[234]|mat[234])$/.test(node.type)?{body:node.body,type:node.type}:null;
  try{return super.emitFunction(node);}finally{this.returnContext=previous;}
 }
 emitBody(body){
  const context=this.returnContext;if(!context)return super.emitBody(body);
  this.addImport('If');this.addImport('bool');this.addImport(context.type);
  let output='';for(const statement of body){const emitted=super.emitBody([statement]);output+=statement.isVariableDeclaration||statement.isComment?emitted:`If( portReturned.not(), () => {${emitted}\n} );\n`;}
  if(body===context.body)output=`const portReturned=bool(false).toVar();const portReturnValue=${context.type}().toVar();\n`+output+'\nreturn portReturnValue;\n';
  return output;
 }
emitVariables(node,isRoot=true){if(node.value)node.needsToVar=true;const next=node.next;node.next=null;let code;try{code=super.emitVariables(node,isRoot);}finally{node.next=next;}return code+(next?';\n'+this.tab+this.emitVariables(next,true):'');}emitExpression(node,...args){if(node.isOperator&&node.isNumericExpression){const numeric=n=>n.isNumber?n.value:n.isUnary?'('+n.type+numeric(n.expression)+')':'('+numeric(n.left)+' '+n.type+' '+numeric(n.right)+')';const type=/^(?:<|>|<=|>=|==|!=|&&|\|\|)$/.test(node.type)?'bool':node.getType();this.addImport(type);return type+'('+numeric(node)+')';}if(node.isReturn&&this.returnContext)return 'portReturnValue.assign('+super.emitExpression(node.value)+'); portReturned.assign(true)';if(node.isUnary&&node.type==='-'&&node.expression.isNumber){this.addImport(node.expression.type);return node.expression.type+'( -'+node.expression.value+' )';}return super.emitExpression(node,...args);}}
 const encoder=new PortEncoder();encoder.iife=true;encoder.reference=true;
 let glsl=code.replaceAll('texture2DLodEXT','textureLod').replaceAll('textureCubeLodEXT','textureLod').replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g,'').replace(/([;}\n])\s*\{(?=\s*(?:vec[234]|float|int)\s)/g,'$1 if(true){');
 if(/\bvec2\s+mul\s*\(/.test(glsl))glsl=glsl.replace(/\bmul\s*\(/g,'portComplexMultiply(');
 glsl=glsl.replace(/\buniform\s+(\w+)\s+([^;]+);/g,(_,type,names)=>names.split(',').map(name=>'uniform '+type+' '+name.trim()+';').join('\n'));
 // Explicit component access avoids a vector-index type inference bug in r184.
 const axisLoop=/for\s*\(\s*int axis=0;axis<3;axis\+\+\)\s*\{/g;let axisMatch;while((axisMatch=axisLoop.exec(glsl))){const begin=axisMatch.index+axisMatch[0].length;let depth=1,end=begin;for(;depth;end++){if(glsl[end]==='{')depth++;if(glsl[end]==='}')depth--;}const body=glsl.slice(begin,end-1);const expanded=[0,1,2].map((axis)=>'if(true){'+body.replace(/\baxis\b/g,String(axis)).replace(/\b(origin|direction|lo|hi|eye)\[([012])\]/g,(_,v,i)=>v+'.'+'xyz'[i])+'}').join('\n');glsl=glsl.slice(0,axisMatch.index)+expanded+glsl.slice(end);axisLoop.lastIndex=axisMatch.index+expanded.length;}
 const nested=/for\s*\([^)]*\)\s*(?=for\s*\()/g;let match;while((match=nested.exec(glsl))){const start=match.index+match[0].length,open=glsl.indexOf('{',start);let depth=1,end=open+1;for(;depth&&end<glsl.length;end++){if(glsl[end]==='{')depth++;if(glsl[end]==='}')depth--;}glsl=glsl.slice(0,start)+'{'+glsl.slice(start,end)+'}'+glsl.slice(end);nested.lastIndex=end+2;}
 const js=new Transpiler(new GLSLDecoder(),encoder).parse(glsl).replaceAll('.remainder(','.mod(').replaceAll('.remainderAssign(','.modAssign(').replace(/\bresult\.(\w+)/g,"result.get('$1')");
 const ids=new Map(Object.entries(uniforms).map(([key,value])=>[value,key]));
 const tsl={...N,...bindings.__functions,struct:(layout)=>N.struct(layout),Fn(callback){const wrapped=(...args)=>{try{return callback(...args);}catch(error){if(typeof window!=='undefined')window.dispatchEvent(new CustomEvent('shader-port-error',{detail:error}));error.message+=' [port '+(code.match(/struct (\w+)Result/)?.[1]??'unknown')+'; '+String(callback).split('\n').find(line=>line.includes('assign'))+']';throw error;}};return N.Fn(wrapped);},reference(property,type,object){const name=ids.get(object);if(bindings[name])return bindings[name];if(!object)throw Error(`Missing shader uniform ${name}`);if(type==='texture'||type==='cubeTexture'){const value=object.value??(type==='cubeTexture'?new T.CubeTexture():new T.Texture());const result=(type==='cubeTexture'?N.cubeTexture:N.texture)(value);result.setUpdateMatrix(false);Object.defineProperty(result,'value',{configurable:true,get:()=>object.value??value,set:next=>{object.value=next;}});return result;}// Array uniforms share the normal uniform group instead of consuming one
 // binding per crew pose array (which exceeds Metal's 12-buffer stage limit).
 if(Array.isArray(object.value))return N.array(object.value.map((value,index)=>N.uniform(value,type).onRenderUpdate(()=>object.value[index])));return N.reference(property,type==='vec3'&&object.value?.isColor?'color':type,object);}};
 // Evaluates only this module's locally generated TSL, never user/network code.
 for(const name of encoder.imports)if(tsl[name]===undefined)throw Error(`Unbound shader operation ${name}`);
 try{return Function(`return (${js.replace(/^\/\/[^\n]*\n/,'').trim().replace(/;$/,'')})`)()(tsl,uniforms);}catch(error){throw Error(`TSL shader translation failed: ${error.message}\n${js}`,{cause:error});}
}
export function portSurfaceHooks(source,node){
 const captured=captureMaterialHooks(source),v=split(captured.vertexShader),f=split(captured.fragmentShader),varyings=declarations(v.header,'varying'),attrs=declarations(v.header,'attribute');
 const uniforms={...captured.uniforms},bind={};
 if(source.envMap)bind.__functions={getIBLRadiance:(view,normal,rough)=>N.pmremTexture(source.envMap,N.mix(view.negate().reflect(normal),normal,rough.pow(4)).normalize().transformDirection(N.cameraViewMatrix),rough).mul(N.reference('envMapIntensity','float',node))};const add=(name,type,value)=>{uniforms[name]={value:null};bind[name]=value;return `uniform ${type} ${name};\n`;};
 let vh=cleanHeader(v.header);
 for(const {name,type} of attrs)vh+=add(name,type,N.attribute(name.replace(/\[.*$/,''),type));
 vh+=add('position','vec3',N.positionGeometry)+add('normal','vec3',N.normalGeometry)+add('uv','vec2',N.uv())+add('modelViewMatrix','mat4',N.modelViewMatrix)+add('modelMatrix','mat4',N.modelWorldMatrix)+add('normalMatrix','mat3',N.highpModelNormalViewMatrix)+add('projectionMatrix','mat4',N.cameraProjectionMatrix)+add('viewMatrix','mat4',N.cameraViewMatrix);
 const vb=v.body.replaceAll('#include <beginnormal_vertex>','vec3 objectNormal=normal;').replaceAll('#include <defaultnormal_vertex>','').replaceAll('#include <begin_vertex>','vec3 transformed=position;').replaceAll('#include <project_vertex>','vec4 mvPosition=modelViewMatrix*vec4(transformed,1.);');
 const vertexCode=program(vh,`${varyings.map(({type,name})=>`${type} ${name};`).join('\n')}\n${vb}`,[['vec3','transformed'],['vec3','objectNormal'],...varyings.map(({type,name})=>[type,name])],'portVertex');
 const vertex=compilePortProgram(preprocess(vertexCode,source),uniforms,bind).portVertex();
 if(/transformed\s*=/.test(v.body))node.positionNode=vertex.get('transformed');
 // Source deformation normals follow the same head/arm matrices as positions.
 if(/objectNormal\s*=/.test(v.body)){const setup=node.setupPosition.bind(node);node.setupPosition=builder=>{N.normalLocal.assign(vertex.get('objectNormal')).toStack();return setup(builder);};}
 const faceNormal=source.side===T.DoubleSide?N.normalViewGeometry.mul(N.frontFacing.select(1,-1)):source.side===T.BackSide?N.normalViewGeometry.negate():N.normalViewGeometry;
 let fh=cleanHeader(f.header);
 for(const {name,type} of declarations(f.header,'varying'))fh+=add(name,type,N.varying(vertex.get(name)));
 fh+=add('vViewPosition','vec3',N.positionView.negate())+add('vMapUv','vec2',source.map?(source.map.updateMatrix(),N.uniform(source.map.matrix).mul(N.vec3(N.uv(source.map.channel),1)).xy):N.uv())+add('portNormal','vec3',source.normalMap||source.bumpMap?N.materialNormal:faceNormal)+add('portGeometryNormal','vec3',faceNormal)+add('portCoatNormal','vec3',source.clearcoatNormalMap?N.materialClearcoatNormal:faceNormal);
 fh+=add('portColor','vec4',N.vec4(N.reference('color','color',node),N.reference('opacity','float',node)))+add('portRoughness','float',source.roughness!==undefined?N.reference('roughness','float',node):N.float(1))+add('portMetalness','float',source.metalness!==undefined?N.reference('metalness','float',node):N.float(0))+add('portEmissive','vec3',N.reference('emissive','color',node).mul(N.reference('emissiveIntensity','float',node)).mul(source.emissiveMap?N.texture(source.emissiveMap).rgb:N.vec3(1)));
 fh+=add('portClearcoat','float',node.isMeshPhysicalNodeMaterial?N.reference('clearcoat','float',node):N.float(0))+add('portCoatRoughness','float',node.isMeshPhysicalNodeMaterial?N.reference('clearcoatRoughness','float',node):N.float(0));
 let initial=`vec4 diffuseColor=portColor;float roughnessFactor=portRoughness,metalnessFactor=portMetalness;vec3 normal=portGeometryNormal,nonPerturbedNormal=portGeometryNormal,clearcoatNormal=portCoatNormal,totalEmissiveRadiance=portEmissive;vec3 rl_indirectDiffuse=vec3(1.),rl_indirectSpecular=vec3(1.);float mat_clearcoat=portClearcoat,mat_clearcoatRoughness=min(1.,max(.0525,portCoatRoughness)+geometryRoughness);vec3 mat_sheenColor=vec3(1.);float mat_diffuseContribution=1.;\n`;
 const map=(key,channel)=>{if(!source[key])return '';fh+=add(key,'sampler2D',N.texture(source[key]).setUpdateMatrix(false));return `texture2D(${key},vMapUv)${channel?'.'+channel:''}`;};
 const colorMap=map('map'),roughMap=map('roughnessMap','g'),metalMap=map('metalnessMap','b');
 const replacements={fog_fragment:'',clipping_planes_fragment:'',alphamap_fragment:'',map_fragment:colorMap?`vec4 sampledDiffuseColor=${colorMap};diffuseColor*=sampledDiffuseColor;`:'',color_fragment:'',roughnessmap_fragment:roughMap?`roughnessFactor*=${roughMap};`:'',metalnessmap_fragment:metalMap?`metalnessFactor*=${metalMap};`:'',normal_fragment_begin:'',normal_fragment_maps:'normal=portNormal;',clearcoat_normal_fragment_begin:'',clearcoat_normal_fragment_maps:'',emissivemap_fragment:'',lights_physical_fragment:'',lights_fragment_begin:'',lights_fragment_maps:'',lights_fragment_end:'',aomap_fragment:'',opaque_fragment:'gl_FragColor=vec4(outgoingLight,diffuseColor.a);'};
 let body=f.body.replace(/#include <([^>]+)>/g,(_,stage)=>{if(!(stage in replacements))throw Error(`Unported shader stage ${stage}`);return replacements[stage];});
 const irradianceScale=body.match(/irradiance\s*\*=\s*([\d.]+)\s*;/)?.[1],iblScale=body.match(/iblIrradiance\s*\*=\s*([\d.]+)\s*;/)?.[1];body=body.replace(/\b(?:irradiance|iblIrradiance)\s*\*=\s*[\d.]+\s*;/g,'');
 const clipPosition=N.cameraProjectionMatrix.mul(N.vec4(N.positionView,1));fh+=add('portFragCoord','vec4',N.vec4(N.screenCoordinate,clipPosition.z.div(clipPosition.w),1));
 fh+=add('vFogDepth','float',N.positionView.z.negate())+add('fogColor','vec3',N.uniform(node.userData.webgpuFog?.color??new T.Color(0xa9cbe2)))+add('fogDensity','float',N.float(node.userData.webgpuFog?.density??1.7/95000));fh+='vec4 linearToOutputTexel(vec4 c){return c;}\n';
 fh+=add('viewMatrix','mat4',N.cameraViewMatrix);fh+=add('cameraPosition','vec3',N.cameraPosition);fh+='vec3 inverseTransformDirection(vec3 d,mat4 m){return normalize((vec4(d,0.)*m).xyz); }\nvec3 transformDirectionByInverseViewMatrix(vec3 d,mat4 m){return normalize((vec4(d,0.)*m).xyz); }\n';
 const hasOptics=/\b(?:outgoingLight|gl_FragColor)\b/.test(body.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g,''));
 const spectralSun=body.includes('portSunGain=');
 if(captured.uniforms.fjordSunModel)initial+='vec4 portSunLong=vec4(0.),portSunShort=vec4(0.);vec2 portSunLongVariance=vec2(0.);';
 if(spectralSun){initial+='vec3 portSunNormal=portGeometryNormal;float portSunRoughness=portRoughness,portSunWeight=0.,portSunGain=1.;';body=body.replaceAll('geometryNormal','normal').replaceAll('material.roughness','min(1.,max(.0525,roughnessFactor)+geometryRoughness)');}
 fh+=add('geometryViewDir','vec3',N.positionViewDirection);
 const lightKeys=['directDiffuse','directSpecular','indirectDiffuse','indirectSpecular'];
 for(const key of lightKeys)fh+=add('portLight_'+key,'vec3',N.vec3(1));
 fh+=add('portOutgoing','vec3',N.vec3(0));
 initial=initial.replace('vec3 rl_indirectDiffuse=vec3(1.),rl_indirectSpecular=vec3(1.);','vec3 '+lightKeys.map(k=>'rl_'+k+'=portLight_'+k).join(',')+';')+'vec3 totalDiffuse=rl_directDiffuse+rl_indirectDiffuse;vec3 outgoingLight=portOutgoing;vec4 portOutput=vec4(0.);';
 fh+=add('geometryRoughness','float',N.max(N.max(N.normalViewGeometry.dFdx().abs().max(N.normalViewGeometry.dFdy().abs()).x,N.normalViewGeometry.dFdx().abs().max(N.normalViewGeometry.dFdy().abs()).y),N.normalViewGeometry.dFdx().abs().max(N.normalViewGeometry.dFdy().abs()).z));
 body=body.replaceAll('gl_FragCoord','portFragCoord').replaceAll('gl_FragColor','portOutput').replaceAll('reflectedLight.','rl_').replaceAll('material.','mat_');
 const fields=[...(captured.uniforms.fjordSunModel?[['vec4','sunLong','portSunLong'],['vec4','sunShort','portSunShort'],['vec2','sunLongVariance','portSunLongVariance']]:[]),...(spectralSun?[['vec3','sunNormal','portSunNormal'],['float','sunRoughness','portSunRoughness'],['float','sunWeight','portSunWeight'],['float','sunGain','portSunGain']]:[]),['vec4','outColor','portOutput'],['vec3','directDiffuse','rl_directDiffuse'],['vec3','directSpecular','rl_directSpecular'],['vec4','color','diffuseColor'],['float','rough','roughnessFactor'],['float','metal','metalnessFactor'],['vec3','normal'],['vec3','coatNormal','clearcoatNormal'],['float','coat','mat_clearcoat'],['float','coatRough','mat_clearcoatRoughness'],['vec3','emissive','totalEmissiveRadiance'],['vec3','indirectDiffuse','rl_indirectDiffuse'],['vec3','indirectSpecular','rl_indirectSpecular'],['vec3','sheenWeight','mat_sheenColor']];
 body=body.replace(/([;}\n])\s*\{(?=\s*(?:vec[234]|float|int)\s)/g,'$1 if(true){');
 const code=preprocess(program(fh,initial+body,fields,'portSurface'),source);
 let surface;try{surface=compilePortProgram(code,uniforms,bind).portSurface();}catch(error){throw Error(`Material ${source.name}: ${error.message}`,{cause:error});}
 node.colorNode=surface.get('color').rgb;node.opacityNode=surface.get('outColor').a;node.roughnessNode=surface.get('rough');node.metalnessNode=surface.get('metal');node.normalNode=surface.get('normal');node.emissiveNode=surface.get('emissive');
 if(node.isMeshPhysicalNodeMaterial){if(source.clearcoat>0){node.clearcoatNode=surface.get('coat');node.clearcoatNormalNode=surface.get('coatNormal');const variants=node.setupVariants.bind(node);node.setupVariants=builder=>{variants(builder);N.clearcoatRoughness.assign(surface.get('coatRough'));};}if(source.sheen>0)node.sheenNode=N.materialSheen.mul(surface.get('sheenWeight'));}
 if(captured.uniforms.fjordSunModel&&!bind.crestSlope)throw Error('Wave-coupled sun requires the existing crest slope varying');
 const original=node.setupLightingModel.bind(node);node.setupLightingModel=builder=>{const model=original(builder),indirect=model.indirect.bind(model),finish=model.finish.bind(model);if(spectralSun){const direct=model.direct.bind(model);model.direct=(data,b)=>{const before=data.reflectedLight.directSpecular.toVar();direct(data,b);const broad=data.reflectedLight.directSpecular.sub(before).toVar(),glintNormal=surface.get('sunNormal'),glint=data.lightDirection.dot(glintNormal).clamp().mul(data.lightColor).mul(N.BRDF_GGX({lightDirection:data.lightDirection,f0:N.specularColor,f90:N.specularF90,roughness:surface.get('sunRoughness'),normalView:glintNormal}));const solar=N.step(.995,data.lightDirection.dot(worldDirectionInView(N.uniform(captured.uniforms.rwSunDirection.value))));let solarLobe=N.mix(broad,glint,surface.get('sunWeight'));
 if(captured.uniforms.fjordSunSpread){
  // Redistribute a small fraction of the same sun energy into a wider GGX
  // lobe. It remains directional; no emissive glitter or additional light.
  const wideNormal=N.normalViewGeometry,wide=data.lightDirection.dot(wideNormal).clamp().mul(data.lightColor).mul(N.BRDF_GGX({lightDirection:data.lightDirection,f0:N.specularColor,f90:N.specularF90,roughness:N.float(.34),normalView:wideNormal}));
  solarLobe=N.mix(solarLobe,wide,N.reference('value','float',captured.uniforms.fjordSunSpread));
 }
 if(captured.uniforms.fjordSunModel){const crestSlope=bind.crestSlope,crestNormal=worldDirectionInView(N.vec3(crestSlope.x.negate(),1,crestSlope.y.negate()));const crestFade=N.float(1).sub(N.smoothstep(24,48,N.positionWorld.xz.sub(N.reference('value','vec2',captured.uniforms.crestCentre)).length())),crestPower=N.reference('value','float',captured.uniforms.crestEnergy).mul(crestFade).mul(N.reference('value','float',captured.uniforms.crestEnabled));const crestVariance=N.vec2(...GEOMETRIC_SLOPE_VARIANCE).mul(crestPower.mul(crestPower));const statistical=waterSunGlitter(data.lightDirection,data.lightColor,surface.get('normal'),N.uniform(captured.uniforms.rwWindAxis.value),N.reference('value','float',captured.uniforms.fjordSunWind),N.reference('value','float',captured.uniforms.fjordGlitterStrength),crestNormal,surface.get('sunLong'),surface.get('sunShort'),surface.get('sunLongVariance'),N.uniform(captured.uniforms.sunShortVariance.value),crestVariance);solarLobe=N.mix(solarLobe,statistical,N.reference('value','float',captured.uniforms.fjordSunModel));}
 data.reflectedLight.directSpecular.assign(before.add(solarLobe.mul(surface.get('sunGain')).mul(captured.uniforms.we_sunStrength?N.reference('value','float',captured.uniforms.we_sunStrength):1).mul(solar)));};}model.indirect=b=>{if(irradianceScale)b.context.irradiance.mulAssign(Number(irradianceScale));if(iblScale)b.context.iblIrradiance.mulAssign(Number(iblScale));indirect(b);b.context.reflectedLight.indirectDiffuse.mulAssign(surface.get('indirectDiffuse'));b.context.reflectedLight.indirectSpecular.mulAssign(surface.get('indirectSpecular'));b.context.reflectedLight.directDiffuse.mulAssign(surface.get('directDiffuse'));b.context.reflectedLight.directSpecular.mulAssign(surface.get('directSpecular'));};if(hasOptics)model.finish=b=>{finish(b);const postBind={...bind,portOutgoing:b.context.outgoingLight};for(const key of lightKeys)postBind['portLight_'+key]=b.context.reflectedLight[key];const post=compilePortProgram(code,uniforms,postBind).portSurface();b.context.outgoingLight.assign(post.get('outColor').rgb);};return model;};
 if(/gl_FragColor\.a\s*=/.test(f.body))node.outputNode=N.vec4(N.output.rgb,surface.get('outColor').a);
 node.userData.shaderPort={vertexCode,code,key:source.customProgramCacheKey(),uniforms:Object.keys(captured.uniforms)};
 return {captured,surface,vertex};
}

export function portRawMaterial(source){
 const node=new T.NodeMaterial();for(const key of ['name','transparent','depthTest','depthWrite','side','forceSinglePass','blending','premultipliedAlpha','toneMapped','fog'])node[key]=source[key];node.onBeforeCompile=T.Material.prototype.onBeforeCompile;node.customProgramCacheKey=T.NodeMaterial.prototype.customProgramCacheKey;
 node.userData={...source.userData,webgpuPort:true};
 const uniforms={...source.uniforms},bindings={};const add=(name,type,value)=>{uniforms[name]={value:null};bindings[name]=value;return `uniform ${type} ${name};\n`;};
 const v=split(source.vertexShader),f=split(source.fragmentShader),vars=declarations(v.header,'varying');
 let header=cleanHeader(v.header).replace(/#include <(?:common|morphtarget_pars_vertex)>/g,'');
 for(const {name,type} of declarations(v.header,'attribute'))header+=add(name,type,N.attribute(name,type));
 header+=add('position','vec3',N.positionLocal)+add('normal','vec3',N.normalLocal)+add('uv','vec2',N.uv())+add('viewMatrix','mat4',N.cameraViewMatrix)+add('modelViewMatrix','mat4',N.modelViewMatrix)+add('modelMatrix','mat4',N.modelWorldMatrix)+add('normalMatrix','mat3',N.highpModelNormalViewMatrix)+add('projectionMatrix','mat4',N.cameraProjectionMatrix);
 let body=v.body.replaceAll('#include <beginnormal_vertex>','vec3 objectNormal=normal;').replaceAll('#include <begin_vertex>','vec3 transformed=position;').replace(/#include <(?:morphnormal_vertex|morphtarget_vertex)>/g,'').replaceAll('gl_Position','portPosition');
 const vertex=compilePortProgram(program(header,`vec4 portPosition;${vars.map(({type,name})=>`${type} ${name};`).join('\n')}${body}`,vars.map(({type,name})=>[type,name]),'portRawVertex'),uniforms,bindings).portRawVertex();
 let fh=cleanHeader(f.header);for(const {name,type} of declarations(f.header,'varying'))fh+=add(name,type,N.varying(vertex.get(name)));
 const clip=N.cameraProjectionMatrix.mul(N.vec4(N.positionView,1));
 fh+=add('portFragCoord','vec4',N.vec4(N.screenCoordinate,clip.z.div(clip.w),1))+add('portFrontFacing','bool',N.frontFacing)+add('cameraPosition','vec3',N.cameraPosition)+add('viewMatrix','mat4',N.cameraViewMatrix)+add('modelViewMatrix','mat4',N.modelViewMatrix)+add('modelMatrix','mat4',N.modelWorldMatrix)+add('projectionMatrix','mat4',N.cameraProjectionMatrix);
 let fb=f.body.replaceAll('gl_FragColor','portOutput').replaceAll('gl_FragCoord','portFragCoord').replaceAll('gl_FrontFacing','portFrontFacing');
 fb=fb.replace(/([;}\n])\s*\{(?=\s*(?:vec[234]|float|int)\s)/g,'$1 if(true){');
 const code=fh+'\nvec4 portRawFragment(){vec4 portOutput=vec4(0.);'+fb.replace(/\breturn\s*;/g,'return portOutput;')+'\nreturn portOutput;}';
 const output=compilePortProgram(preprocess(code,source),uniforms,bindings).portRawFragment();node.fragmentNode=output;
 node.userData.shaderPort={key:source.customProgramCacheKey(),raw:true,code,uniforms:Object.keys(source.uniforms)};
 node.onBeforeRender=(...args)=>source.onBeforeRender(...args);
 return node;
}

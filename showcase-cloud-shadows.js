// Lightweight scenic cloud shade, not an extra shadow-map render pass.
// World coordinates keep the pattern continuous across terrain tile boundaries.
export function applyShowcaseCloudShadows(shader,time){
 shader.uniforms.showcaseShadeTime=time;
 shader.vertexShader='varying vec3 showcaseShadeWorld;\n'+shader.vertexShader;
 shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nshowcaseShadeWorld=(modelMatrix*vec4(position,1.)).xyz;');
 shader.fragmentShader=`uniform float showcaseShadeTime;
 varying vec3 showcaseShadeWorld;
 float shadeHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 float shadeNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(shadeHash(i),shadeHash(i+vec2(1,0)),f.x),mix(shadeHash(i+vec2(0,1)),shadeHash(i+vec2(1)),f.x),f.y);}
 `+shader.fragmentShader;
 shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
 vec2 shadeP=(showcaseShadeWorld.xz+vec2(11.,-5.)*showcaseShadeTime+showcaseShadeWorld.y*vec2(.35,.2))/1500.;
 float shadeField=.72*shadeNoise(shadeP)+.28*shadeNoise(shadeP*2.13+17.);
 float cloudShade=smoothstep(.42,.68,shadeField);
 reflectedLight.directDiffuse*=1.-.32*cloudShade;
 reflectedLight.directSpecular*=1.-.32*cloudShade;
 `);
}

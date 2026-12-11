// Three r184 derives shadow alpha from colorNode.a. Ported physical colour
// nodes contain a complete procedural surface program; opaque casters need
// none of that fragment work. Match WebGL's opaque depth-only shadow path.
export function opaqueShadowNodes(material){
 const port=material.userData?.shaderPort;
 if(!port||port.raw||material.transparent||material.alphaTest>0||material.alphaToCoverage||material.opacity<1||material.transmission>0||material.transmissionNode||material.castShadowNode||material.maskNode||material.maskShadowNode||/\bdiscard\b/.test(port.code||''))return null;
 return {colorNode:null,depthNode:material.depthNode??null,positionNode:material.castShadowPositionNode??material.positionNode??null};
}

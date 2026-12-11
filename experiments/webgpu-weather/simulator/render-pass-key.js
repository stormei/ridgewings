// Three r184 keys RenderObjects by attachment format and lights, not by
// renderer.contextNode. Independent atmosphere graphs must retain independent
// entries even when their target formats and visible lights are identical.
export function atmospherePassKey(contextNode,passId=null){
 return `${passId??'default'}:atmosphere-${contextNode.id}`;
}

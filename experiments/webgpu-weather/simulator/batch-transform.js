import * as N from 'three/tsl';
// Match Three r184 BatchNode's indirect lookup. The original surface hooks
// expect a component's model matrix even when native geometry is batched.
export const componentBatchMatrix=N.Fn((_,builder)=>{
 const object=builder.object;if(!object.isBatchedMesh)return N.mat4(1);
 const index=builder.getDrawIndex()===null?N.instanceIndex:N.drawIndex;
 const indirect=N.textureLoad(object._indirectTexture),indirectSize=N.int(N.textureSize(indirect,0).x),id=N.int(index);
 const instance=N.textureLoad(object._indirectTexture,N.ivec2(id.mod(indirectSize),id.div(indirectSize))).x;
 const matrices=object._matricesTexture,size=N.int(N.textureSize(N.textureLoad(matrices),0).x),offset=N.int(instance).mul(4),x=offset.mod(size),y=offset.div(size);
 return N.mat4(...[0,1,2,3].map(column=>N.textureLoad(matrices,N.ivec2(x.add(column),y))));
});
export const componentModelMatrix=N.Fn((_,builder)=>builder.object.isBatchedMesh?N.modelWorldMatrix.mul(componentBatchMatrix()):N.modelWorldMatrix);
export const componentModelViewMatrix=N.Fn((_,builder)=>builder.object.isBatchedMesh?N.modelViewMatrix.mul(componentBatchMatrix()):N.modelViewMatrix);
export const componentNormalViewMatrix=N.Fn((_,builder)=>{
 if(!builder.object.isBatchedMesh)return N.highpModelNormalViewMatrix;
 const matrix=N.mat3(componentBatchMatrix()),columns=[0,1,2].map(i=>matrix.element(i));
 const normal=N.mat3(...columns.map(column=>column.div(column.dot(column))));
 return N.highpModelNormalViewMatrix.mul(normal);
});

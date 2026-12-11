let enabled=true;
export function setSingleDrawEnabled(value){enabled=!!value;}
export function singleDrawEnabled(){return enabled;}
// Preserve Three's batch transforms and material shading. A vertex attribute
// identifies each component, allowing one indexed draw for the whole material.
export function singleDrawBuilder(builder){
 if(builder.object?.userData?.singleDrawBatch)builder.getDrawIndex=()=>builder.getAttribute('nativeBatchId','uint').name;
 return builder;
}
export function installSingleDrawBatch(batch){
 const onBeforeRender=batch.onBeforeRender;batch.userData.singleDrawBatch=true;
 const data=batch._indirectTexture.image.data;for(let i=0;i<data.length;i++)data[i]=i;batch._indirectTexture.needsUpdate=true;
 const ranges=new Map(),visibility=new Map(),index=batch.geometry.index;
 function remember(geometryId){const range=batch.getGeometryRangeAt(geometryId);ranges.set(geometryId,{...range,indices:index.array.slice(range.indexStart,range.indexStart+range.indexCount)});}
 for(let i=0;i<batch._geometryCount;i++)remember(i);
 function write(geometryId,visible){const range=ranges.get(geometryId);if(visible)index.array.set(range.indices,range.indexStart);else index.array.fill(range.vertexStart,range.indexStart,range.indexStart+range.indexCount);index.addUpdateRange(range.indexStart,range.indexCount);index.needsUpdate=true;}
 const setVisible=batch.setVisibleAt;batch.setVisibleAt=function(id,value){setVisible.call(this,id,value);visibility.set(this.getGeometryIdAt(id),value);write(this.getGeometryIdAt(id),value);return this;};
 const setGeometry=batch.setGeometryAt;batch.setGeometryAt=function(id,geometry){const result=setGeometry.call(this,id,geometry);remember(id);if(visibility.get(id)===false)write(id,false);return result;};
 batch.onBeforeRender=function(...args){if(enabled){this._multiDrawStarts[0]=0;this._multiDrawCounts[0]=index.count;this._multiDrawCount=1;}else{onBeforeRender.apply(this,args);for(let i=0;i<data.length;i++)data[i]=i;this._indirectTexture.needsUpdate=true;}};
 batch._multiDrawStarts[0]=0;batch._multiDrawCounts[0]=index.count;batch._multiDrawCount=1;
}

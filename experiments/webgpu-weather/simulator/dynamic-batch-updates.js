let enabled=typeof location!=='undefined'&&new URLSearchParams(location.search).has('selectiveBatchUpdates');
let stats={updates:0,attributes:0,bytes:0,unchangedIndexBytes:0};
export function selectiveBatchUpdatesEnabled(){return enabled;}
export function setSelectiveBatchUpdatesEnabled(value){enabled=!!value;stats={updates:0,attributes:0,bytes:0,unchangedIndexBytes:0};}
export function selectiveBatchUpdateReport(){return {...stats};}
export const attributeVersion=attribute=>attribute.isInterleavedBufferAttribute?attribute.data.version:attribute.version;

// Deformation does not change topology or the fixed nativeBatchId attribute.
// Copy exactly the changed vertex channels into their existing packed ranges.
// Unusual formats and topology changes retain Three's full update path.
export function updateDynamicBatch(record){
 if(!enabled)return false;
 const {source,batch,id,reverse}=record,geometry=source.geometry;
 if(geometry.index!==record.index||geometry.index?.version!==record.indexVersion)return false;
 const geometryId=batch.getGeometryIdAt(id),range=batch.getGeometryRangeAt(geometryId),info=batch._geometryInfo[geometryId];
 if(!range||!info||range.vertexCount!==geometry.attributes.position.count)return false;
 const changed=[];
 for(const [name,previous]of Object.entries(record.attributes)){
  const attribute=geometry.attributes[name];
  if(attribute===previous.attribute&&attributeVersion(attribute)===previous.version)continue;
  const target=batch.geometry.attributes[name];
  if(!target||attribute.isInterleavedBufferAttribute||attribute.isInstancedBufferAttribute||attribute.isFloat16BufferAttribute||target.isFloat16BufferAttribute||attribute.array.constructor!==target.array.constructor||attribute.itemSize!==target.itemSize||attribute.normalized!==target.normalized||attribute.count!==range.vertexCount||reverse&&!geometry.index&&attribute.count%3)return false;
  changed.push({attribute,target});
 }
 for(const {attribute,target}of changed){
  const size=attribute.itemSize,start=range.vertexStart*size;
  if(reverse&&!geometry.index){
   for(let vertex=0;vertex<attribute.count;vertex+=3)for(let corner=0;corner<3;corner++)for(let component=0;component<size;component++)target.array[start+(vertex+corner)*size+component]=attribute.array[(vertex+2-corner)*size+component];
  }else target.array.set(attribute.array,start);
  target.addUpdateRange(start,attribute.array.length);target.needsUpdate=true;
  stats.attributes++;stats.bytes+=attribute.array.byteLength;
 }
 // Match setGeometryAt's bounds and culling invalidation policy.
 info.boundingBox=geometry.boundingBox?.clone()??null;
 info.boundingSphere=geometry.boundingSphere?.clone()??null;
 batch._visibilityChanged=true;
 stats.updates++;stats.unchangedIndexBytes+=geometry.index?.array.byteLength??0;
 return true;
}

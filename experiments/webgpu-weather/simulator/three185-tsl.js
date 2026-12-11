import {struct as nativeStruct} from '../../../node_modules/three/build/three.tsl.js';
export * from '../../../node_modules/three/build/three.tsl.js';
// Takram 0.19 consumes the r184 constructor.layout API. r185 exposes the
// StructTypeNode through a constructor proxy instead; keep the same type and
// shader layout, with a non-enumerable compatibility alias for Takram.
export function struct(members,name=null){
 const constructor=nativeStruct(members,name),layout=constructor().structTypeNode;
 if(!Object.hasOwn(layout,'layout'))Object.defineProperty(layout,'layout',{value:layout,configurable:true});
 if(!Object.hasOwn(layout,'isStruct'))Object.defineProperty(layout,'isStruct',{value:true,configurable:true});
 Object.defineProperty(constructor,'layout',{value:layout,configurable:true});
 Object.defineProperty(constructor,'isStruct',{value:true,configurable:true});
 return constructor;
}

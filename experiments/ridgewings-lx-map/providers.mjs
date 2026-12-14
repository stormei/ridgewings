import {loadBjorliDtm1,sampleBjorliDtm1} from '/src/scenery/bjorli/bjorli-dtm1.js';
import {loadBjorliDtm10,sampleBjorliDtm10} from '/src/scenery/bjorli/bjorli-dtm10.js';
export const field={lat:62.235,lon:8.245278,x:0,z:0,id:'ENLB',elevationM:583,landable:true,name:'BJORLI'};
export async function kartverket(){
 await loadBjorliDtm10();
 let fine=true;
 try{await loadBjorliDtm1()}catch{fine=false}
 return {title:fine?'Kartverket · 10 m + 1 m':'Kartverket · 10 m only',height(x,z){
  const coarse=sampleBjorliDtm10(x,z);
  if(coarse===null)return null;
  return fine?sampleBjorliDtm1(x,z,coarse):coarse;
 }};
}

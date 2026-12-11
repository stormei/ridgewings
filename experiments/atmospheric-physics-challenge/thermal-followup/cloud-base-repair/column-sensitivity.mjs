import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const [checkout,exposed,auditFile]=process.argv.slice(2);
const {atmosphericColumn,setImportedAtmosphere}=await import(pathToFileURL(resolve(checkout,'atmosphere-profile.js')));
const {days:[{date,windows}]}=JSON.parse(readFileSync(exposed,'utf8'));
const {windows:audit}=JSON.parse(readFileSync(auditFile,'utf8'));
if(date!=='20210710')throw new Error('Only the exposed July development case may be used');
const results=windows.map((w,i)=>{
 const {endHour,profile}=w;
 setImportedAtmosphere(profile);
 const heat=audit[i].medianStoredExcessK/profile.excess;
 const {top,condensation}=atmosphericColumn('imported',0,heat);
 return {endHour,heatedSourceExcessK:audit[i].medianStoredExcessK,capM:profile.inversion,
  topM:top,condensationM:condensation};
});
console.log(JSON.stringify(results,null,2));

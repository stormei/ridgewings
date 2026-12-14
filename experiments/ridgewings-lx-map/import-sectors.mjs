// Offline conversion only. No HTML, contact details or activation claims.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const root=new URL('../../tmp/lx-nav/',import.meta.url);
const layers=['luftrom_ctr_tiz','luftrom_rmz_tmz','obs_fareomrader','forbud_restriksjoner'];
const sources=[],zones=[];
for(const layer of layers){
 const file=layer+'.geojson',raw=readFileSync(new URL(file,root));
 sources.push({url:'https://dronesoner.no/data/'+file,bytes:raw.length,sha256:createHash('sha256').update(raw).digest('hex')});
 for(const {properties:p,geometry:g} of JSON.parse(raw).features){
  if(g.type!=='Polygon')throw Error(g.type);
  if(!g.coordinates.flat().every(([x,y])=>Number.isFinite(x)&&Number.isFinite(y)))throw Error('coordinates');
  if(layer==='forbud_restriksjoner'&&!/^(EN )?R\s*\d/.test(p.navn))continue;
  if(layer==='obs_fareomrader'&&!/^END\d/.test(p.navn))continue;
  const type=p.type??(layer.startsWith('forbud')?'R':'D');
  zones.push({name:p.navn??p.Navn,type,category:p.luftromsklasse??'',lower:p.lower_limit??'?',upper:p.upper_limit??'?',rings:g.coordinates.map(r=>r.map(([lon,lat])=>[lon,lat]))});
 }
}
const out={credit:'Kilde: Luftfartstilsynet / dronesoner.no',license:'https://dronesoner.no/lisensvilkaar.html',retrieved:'2026-12-12',sources,zones};
writeFileSync(new URL('sectors.mjs',import.meta.url),'// Selected Norwegian public layers under NLOD 2.0. See ATTRIBUTION.md.\nexport default '+JSON.stringify(out)+';\n');
console.log(zones.length,zones.filter(z=>!z.name).length,zones.filter(z=>z.lower==='?').length);

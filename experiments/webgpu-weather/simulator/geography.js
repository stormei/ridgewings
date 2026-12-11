export const SITE=Object.freeze({name:'Molde / Årø',icao:'ENML',lat:62.745594,lon:7.267617,elevationM:3,headingDeg:70.98,runwayM:2220,widthM:45});
export const BOUNDS={west:6.87,south:62.55,east:7.53,north:62.81};
export const metresLon=111320*Math.cos(SITE.lat*Math.PI/180);
export const local=(lat,lon)=>({x:(lon-SITE.lon)*metresLon,z:(SITE.lat-lat)*111320});
export const geodetic=(x,z)=>({lat:SITE.lat-z/111320,lon:SITE.lon+x/metresLon});
export function tileXY(lat,lon,z){const n=2**z;return{x:Math.floor((lon+180)/360*n),y:Math.floor((1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*n)};}
export const tileLon=(x,z)=>x/2**z*360-180;
export const tileLat=(y,z)=>Math.atan(Math.sinh(Math.PI*(1-2*y/2**z)))*180/Math.PI;
export function solarDirection(hour=14,site=SITE,instant=null){
 const rad=Math.PI/180,n=(instant?new Date(instant).getTime():Date.UTC(2026,6,15)+(hour-(site.utcOffsetHours??2))*3600000)/86400000+2440587.5-2451545;
 const a=(357.528+.9856003*n)*rad,l=(280.46+.9856474*n)*rad+(1.915*Math.sin(a)+.02*Math.sin(2*a))*rad,e=(23.439-.0000004*n)*rad;
 const ra=Math.atan2(Math.cos(e)*Math.sin(l),Math.cos(l)),d=Math.asin(Math.sin(e)*Math.sin(l)),h=(18.697374558+24.06570982441908*n+site.lon/15)*15*rad-ra,p=site.lat*rad;
 return [-Math.cos(d)*Math.sin(h),Math.sin(d)*Math.sin(p)+Math.cos(d)*Math.cos(p)*Math.cos(h),-(Math.sin(d)*Math.cos(p)-Math.cos(d)*Math.cos(h)*Math.sin(p))];
}
export function runwayElevation(x,z,height){const angle=SITE.headingDeg*Math.PI/180,along=x*Math.sin(angle)-z*Math.cos(angle),across=x*Math.cos(angle)+z*Math.sin(angle);const t=Math.max(0,Math.min(1,(85-Math.abs(across))/35))*Math.max(0,Math.min(1,(SITE.runwayM/2+90-Math.abs(along))/55));return height+(SITE.elevationM-height)*t;}

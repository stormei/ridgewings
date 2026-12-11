import fs from 'node:fs';
import path from 'node:path';

const root = process.argv[2] && fs.realpathSync(process.argv[2]);
if (!root?.startsWith('/private/tmp/') || !fs.existsSync(path.join(root,'.aro-disposable'))) {
  throw Error('Expected the disposable Årø root');
}
const file = path.join(root,'game.js');
const source = fs.readFileSync(file,'utf8');
const anchor = `  fjordVessels.update(0,true);
  aroVesselState=fjordVessels.inspectRunway(runwayGroup,AIRPORT.widthM,AIRPORT.runwayM);`;
const replacement = `  // Match the stationary calibration scene. Native flight positions and shows
  // the ships in its existing vessel update path.
  fjordVessels.update(0,false);
  aroVesselState={...fjordVessels.inspectRunway(runwayGroup,AIRPORT.widthM,AIRPORT.runwayM),stationaryScene:true};`;
if (source.split(anchor).length!==2) throw Error('Unexpected vessel capture anchor');
fs.writeFileSync(file,source.replace(anchor,replacement));

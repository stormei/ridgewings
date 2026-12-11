import fs from 'node:fs';
import path from 'node:path';

const root = process.argv[2];
if (!root || !fs.existsSync(path.join(root,'.aro-disposable'))) throw Error('Disposable Årø root required');
const file = path.join(root,'environment.js');
let source = fs.readFileSync(file,'utf8');
function edit(before,after) {
  if (source.split(before).length!==2) throw Error('Unexpected environment anchor '+before);
  source=source.replace(before,after);
}
edit("import {withFrameMatrices} from './scene-frame-matrices.js';",
  "import {withFrameMatrices} from './scene-frame-matrices.js';\nimport {createFixedShadowReuse} from './aro-shadow-reuse.mjs';");
edit('  function render(deltaTime){', `  const aroShadowOptions=new URLSearchParams(window.location.search);
  const aroReuseShadows=aroShadowOptions.has('aroBaseline')&&aroShadowOptions.has('aroReuseShadows')
    ?createFixedShadowReuse():null;
  function render(deltaTime){`);
edit("scenePass.render=(...args)=>passProfiler.measure('main scenery',()=>drawScenery(...args));",
  `scenePass.render=(...args)=>passProfiler.measure('main scenery',()=>{
        const draw=()=>drawScenery(...args);
        if(aroReuseShadows&&!hasVisibleForeground(foregroundObject,foregroundGlassObjects)){
          return aroReuseShadows(renderer,scene,camera,draw);
        }
        return draw();
      });`);
edit('    }else {renderer.clear(true,true,true);renderer.render(scene,camera);}',
  `    }else {
      renderer.clear(true,true,true);
      if(aroReuseShadows)aroReuseShadows(renderer,scene,camera,()=>renderer.render(scene,camera));
      else renderer.render(scene,camera);
    }`);
fs.copyFileSync(new URL('./shadow-reuse.mjs',import.meta.url),path.join(root,'aro-shadow-reuse.mjs'));
fs.writeFileSync(file,source);

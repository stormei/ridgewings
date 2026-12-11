"""Prepare identical isolated browser copies plus the frozen benchmark hooks."""
from pathlib import Path
import shutil
import subprocess
import sys

HERE=Path(__file__).parent
root=HERE.parents[2]
dest=Path(sys.argv[1]).resolve()
bundle=HERE.parent/'execution'/'flightline-atmosphere.bundle'
repo=dest/'frozen-source'
assert not repo.exists()
dest.mkdir(parents=True,exist_ok=True)
subprocess.run(['git','clone','--quiet',str(bundle),str(repo)],check=True)
get=lambda ref,path: subprocess.check_output(['git','show',f'{ref}:{path}'],cwd=repo)
frozen={'baseline':'8e87adfa0e40ea8f19263be15b5144ededce44d5',
        'candidate':'22a8f3ca81f0144fae04e1440dc250e98a347f28'}
controls=(HERE/'browser-controls.js').read_text().strip()
sequence=(HERE/'browser-sequence.js').read_text()
for variant,commit in frozen.items():
    app=dest/variant
    app.mkdir()
    for suffix in ('js','html','css','json'):
        for path in root.glob('*.'+suffix):
            shutil.copy2(path,app/path.name)
    for name in ('aircraft','instruments','public','river-data','scenery-place-data','water','node_modules'):
        (app/name).symlink_to(root/name,target_is_directory=True)
    sources=['game.js','soaring-weather.js','thermal-parcels.js','atmosphere-profile.js','thermal-core.js','terrain-airflow.js']
    if variant=='candidate':
        sources.append('ridge-spectrum.js')
    for source in sources:
        (app/source).write_bytes(get(commit,source))
    (app/'revision.txt').write_text(commit+'\n')
    game=app/'game.js'
    code=game.read_text()
    hook=' const simDt=flying?wallDt*simulationRate:0;'
    assert code.count(hook)==1
    game.write_text(code.replace(hook,""" // Benchmark-only fixture: hold the departure pose while the full scene warms.
 const matchedBenchmark=new URLSearchParams(location.search).get('benchphase')==='matched'&&fullFlightAutoTest;
 const aligningBenchmark=matchedBenchmark&&['preparing','warming'].includes(nativeFlightBenchmark?.phase);
 const simDt=flying&&!aligningBenchmark?wallDt*simulationRate:0;"""))
    page=app/'index.html'
    page.write_text(page.read_text().replace('<head>','<head><script>\n'+controls+'\n</script>',1)
                    .replace('</head>','<script>'+sequence+'</script></head>',1))
    server=app/'flight-benchmark-server.js'
    server.write_text(server.read_text().replace("capturedBy:'same-origin","benchRequest:req.headers.referer,capturedBy:'same-origin"))
    (app/'local.config.mjs').write_text("""import {flightBenchmarkServer} from './flight-benchmark-server.js';
export default {cacheDir:'.vite-cache',plugins:[flightBenchmarkServer()], resolve:{preserveSymlinks:true},
  optimizeDeps:{include:['three','postprocessing','@takram/three-atmosphere','@takram/three-clouds','@0x62/jsbsim-wasm']},
  server:{watch:{ignored:['**/reports/native-flight/**']}}};
""")

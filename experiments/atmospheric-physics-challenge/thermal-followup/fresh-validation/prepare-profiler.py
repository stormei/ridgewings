"""Create two throwaway CPU attribution fixtures from the matched browser copies."""
from pathlib import Path
import shutil
import sys

run = Path(sys.argv[1])
for variant in ("baseline", "candidate"):
    source = run / variant
    fixture = run / f"profile-{variant}"
    shutil.copytree(source, fixture, symlinks=True, ignore=shutil.ignore_patterns("reports", "prior-native-flight"))

    def update(file, replacements):
        path = fixture / file
        code = path.read_text()
        for before, after in replacements:
            assert code.count(before) == 1, before
            code = code.replace(before, after)
        path.write_text(code)

    update("index.html", [
        ("i<10?'off':'on'", "i<2?'off':'on'"),
        ("4337:4336", "4347:4346"),
        ("step<19&&", "step<3&&"),
        ("+'&benchphase=matched'", "+'&benchphase=matched&perf=1&weatherperf=1'"),
    ])
    update("game.js", [
        ("render:0});nativeFlightPreviousCpu=",
         "render:0,stageWork:flightPerformance.lastFrame});nativeFlightPreviousCpu="),
        ("return cachedElevation(lat,lon)-AIRPORT.elevationM}",
         "return flightPerformance.measure('terrain elevation lookup',()=>cachedElevation(lat,lon)-AIRPORT.elevationM)}"),
    ])
    update("full-flight-benchmark.js", [
        ("let result=null,track=[],nextTrack=0,lastPhase='',nextProgress=0;",
         "let result=null,track=[],nextTrack=0,lastPhase='',nextProgress=0;\n"
         " const stages=new Map();\n"
         " const weatherStart=()=>Array.from(document.querySelectorAll('button')).find(button=>button.textContent"
         "==='Restart weather profile (30 seconds)')?.click();\n"
         " const weatherReport=()=>Array.from(document.querySelectorAll('pre')).find(node=>node.textContent"
         ".startsWith('CPU WEATHER PROFILE'))?.textContent??null;\n"
         " const stageReport=()=>Object.fromEntries([...stages].map(([key,values])=>{"
         "const sorted=[...values].sort((a,b)=>a-b);"
         "return [key,{frames:values.length,meanMs:values.reduce((a,b)=>a+b,0)/values.length,"
         "p95Ms:sorted[Math.ceil(.95*values.length)-1]}];}));"),
        ("if(next.phase!==lastPhase){lastPhase=next.phase;",
         "if(next.phase==='measuring'&&frame.stageWork){\n"
         "  if(lastPhase!=='measuring')weatherStart();\n"
         "  for(const [name,ms] of Object.entries({...frame.stageWork.stages,renderSubmission:frame.stageWork.render})){"
         "if(!stages.has(name))stages.set(name,[]);stages.get(name).push(ms);}\n }"
         "\n if(next.phase!==lastPhase){lastPhase=next.phase;"),
        ("result={...next.result,flightTrack:track,userAgent:",
         "result={...next.result,cpuAttribution:stageReport(),weatherAttribution:weatherReport(),"
         "flightTrack:track,userAgent:"),
    ])

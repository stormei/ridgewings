# RidgeWings · LX9070 navigation experiment

[Open the lab](http://127.0.0.1:4198/ridgewings/). The Instrument view scrubs a synthetic 220 s flight across ENLB. Use PAGE or the Map, Data and Profile shortcuts in APT. Shift-click turns the bench dial backwards. AS 33 Me offers inspection and a recorded JSBSim circling replay. See [soaring notes](docs/soaring.md). Live flight starts a fresh Bjorli JSBSim session. Manual zoom leaves automatic fitting. The controls beside the display are diagnostic shortcuts.

Only Kartverket supplies map elevation. See [technical notes](docs/evidence.md) and [credits](ATTRIBUTION.md). No terrain from this experiment feeds aircraft physics. The former comparison reader and upload interface have been removed.

## Final glide
See [test assumptions and limits](docs/final-glide.md). Set the replay to 90 s. Compare MC 0, 1 and 2 in Profile. Change the arrival reserve separately. Live flight uses real simulator telemetry, while the instrument replay uses a synthetic starting position.

## In-flight mouse controls

Use [the live controls guide](docs/in-flight-controls.md) for the latest version. The software installation requires all three staging steps. Click the cockpit display or LX9070 launcher to enlarge the keys. Press the third lower button twice for MC/BAL.

## Local reproduction

Requires Node 22, existing project resources and the local C3 archive. The staging script verifies its manifest and copies the runtime into a disposable site. From the project root run

```sh
d=experiments/ridgewings-lx-map
mkdir -p tmp/lx-final tmp/lx-soar
node "$d/measure-me.mjs"
node "$d/flights.mjs"
node "$d/measure-es.mjs"
node "$d/flights.mjs" --es
node "$d/circles.mjs"
node "$d/stage.mjs"
node "$d/panel-stage.mjs"
node "$d/mouse-stage.mjs"
(cd tmp/lx-maps/site && node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4198 --strictPort)
```

The following older probe set applies only to the archived pre-mouse version. For current tests use the live controls guide. In a separate scratch checkout with the local archives, Chrome, Playwright and sharp, the following reproduces development checks from the project root. Use a fresh output name. The generation commands above replace the working flight fixtures. Keep archived runs separate. The original run is closed.

```sh
d=experiments/ridgewings-lx-map
id=new-id
export LX_OUTPUT="$PWD/tmp/lx-soar/$id"
test ! -e "$LX_OUTPUT" || exit 1
sh "$d/validate.sh" "$id" &&
node "$d/controls.cjs" &&
node "$d/check.cjs" --live &&
node "$d/hardware.cjs" &&
node "$d/cadence.cjs" &&
node "$d/compare-view.cjs"
```

Compare the timings and pixel deltas with the frozen criteria even when the probes exit successfully. The C3 harness and baseline in tmp/lx-run are required. Staged builds omit copying public files. The historical report generator `node experiments/ridgewings-lx-map/soaring-report.mjs` uses the archived base, t1 through t8, pilot trials and selection manifest in tmp/lx-soar. The older final-report.mjs and report.mjs use separate archives. No deployment is intended.

See [the cockpit integration record](docs/cockpit.md) for the earlier software-only AS 33 Me preview. Apply panel-stage.mjs after stage.mjs to use that installation.

See [task navigation and Norwegian airspace](docs/task-navigation.md) for the latest isolated preview and reproduction instructions.

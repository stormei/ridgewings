# RidgeWings · LX9070 navigation experiment

AS 33 Me at Bjorli, portrait 480 × 800, English Gen 4 non-touch. See [LXNAV 9.55 rev 64](https://gliding.lxnav.com/wp-content/uploads/manuals/lx90xx-80xxUserManualEnglishVer955rev64.pdf#page=171) pp. 30, 37, 171–173 and 184–188 for controls, task pages and edit banks. The labels and layout follow the reference where practical. Mouse detents, local storage, navigation rules and airspace browser are simulator designs.

## Fly the example

From APT click MODE twice for TSK. PAGE cycles map, navigation data, task data, terrain and progress. Press 8 twice for EDIT, then PAGE to highlight a point. Use 6 for cylinder size, 8 for a point, 3 for time. PAGE changes a value. 7 confirms and 5 cancels. MORE on 4 reveals insertion, deletion, inversion, local save and additional commands. Return to the first bank and use OK to apply or CANCEL to discard. Applying starts a new instrument route in live flight. Bench seeks reconstruct the selected route from replay history. The simulator task manager remains independent.

From the map press 4 twice then 2 or 3 for manual previous or next. On N3 a manual advance suppresses automatic task speed. Use 1 twice and 8 for regional airspace. PAGE changes area, 5 closes. The 20 km list can be empty at Bjorli. This carries no clearance implication. The optional SIM ZONE is synthetic.

## Assumptions and limits

One local CUP task, 2–30 non-overlapping adjacent cylinders in the editor, points within the Bjorli test square (±8 km). Start on exit and then enter successive turn and finish cylinders. Straight segments bridge at most one second of valid airborne samples at 120 Hz. Event time is the detecting sample. Progress estimates use centre distances. No AAT scoring, start lines, alternate starts, flight recorder declaration, radio, FLARM or scoring authority. A steady wind and the selected simulated polar apply along the remaining centreline, with a single finish reserve. Terrain checks sample the route, without a lateral buffer. The visible profile uses 401 points. No real-world navigation use.

The regional list uses a local east/south projection with ENLB origin. Distance is to the polygon footprint, approximate over regional distances. No nationwide chart, full TMA, live status, NOTAM, QNH or flight-level conversion. The 60 s constant-vector and 1 km proximity cues cannot establish penetration. See [source terms](../ATTRIBUTION.md). Known missing limits stay unknown. Map, labels, colors and typography are original approximations. Hardware dimensions and materials were unchanged. No new physical metrology.

## Reproduction

Use Node 22 and the isolated staging and server instructions in [mouse controls](in-flight-controls.md). Retain the matching archived sources, prior terrain and recorded fixtures. With original GeoJSON files in tmp/lx-nav, node experiments/ridgewings-lx-map/import-sectors.mjs regenerates sectors.mjs offline. From repository root run node --test experiments/ridgewings-lx-map/*.test.mjs tests/bjorli-dtm1.test.mjs. The archived full runner uses sh experiments/ridgewings-lx-map/nav-run.sh n3 in a fresh scratch area with the same local dependencies, NODE_PATH, Chrome and Vite server. It refuses to replace an attempt. Check every exit code in status. Generate the cumulative offline report from the saved archives with node experiments/ridgewings-lx-map/nav-report.mjs. No reserved evaluation or integration.

## Decision

N1 failed staging at the page rewrite. N2 passed the development tests but zoomed to VALLEY alone. N3 retained for experimental preview after 34 unit, 77 regression, 27 live checkpoints and 17 hardware panel comparisons. Three fixed p95 windows measured 16.7 ms each. The unchanged outer mask measured 28 pixels over threshold. First-use cache misses reached 4.8 ms p95. The staged site and evidence are pinned by tmp/lx-nav/preview.sha. The parked Eurofox asset remains missing in the isolated scene. No paired game performance qualification or reserved tests. All three attempts spent.

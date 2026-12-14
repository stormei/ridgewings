# RidgeWings · AS 33 software installation

12 December 2026. Separate cockpit development milestone. Three attempts maximum, 30 minutes, 90 captures, 500 MB outputs, two CPU hours and half a GPU hour. No external downloads, paid services, holdouts or simulator merge. The original master and simulator remain protected. The C3 geometry experiment stays in its archive and can be staged independently. Its mechanical measurements do not apply to the software installation.

The staged instrument uses the original AS 33 Me cockpit fit export across inspection, replay and flight. The baseline GLB fingerprint is verified before copying. No new geometry, material authoring or aircraft exports. Only the LCD and interactions are under test here. The software shares the existing navigation core with the AS 33 Es bench. The three-dimensional comparison uses the original 1440 × 960 camera and unchanged LCD rectangle. Previous red pixels around the bezel were caused principally by changing the housing during the software test. Keeping the original installation isolates the software change.

## Reproduction

The project root needs the archives and local fixtures described in the [lab README](../README.md). To prepare the software installation in a disposable staging area with those inputs available, run

```sh
d=experiments/ridgewings-lx-map
node "$d/stage.mjs"
node "$d/panel-stage.mjs"
(cd tmp/lx-maps/site && node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4198 --strictPort)
```

Running only the first staging command restores the earlier C3 study. The two commands together apply the software configuration. Use a separate local checkout to reproduce historical probes. Each archived source directory in tmp/lx-panel/p*/source records the exact scripts for that attempt. The harness assumes project-relative paths and Playwright, Chrome and sharp. Run the archived scripts from experiments/ridgewings-lx-map with the corresponding empty output name. The runner refuses existing result directories. Each completed run records 28 PNG screenshots and two transient iframe samples. JPEG previews and the computed difference image are derivatives. The extra motion probe does not take screenshots. The comparison processes return success on measurement completion, even if timing exceeds the limits.

```sh
sh experiments/ridgewings-lx-map/panel-run.sh p2
node experiments/ridgewings-lx-map/panel-results.mjs p2
```

The report uses the prior local soaring report, raw logs, images, and tmp/lx-panel/decisions.txt. Generate it with `node experiments/ridgewings-lx-map/panel-report.mjs`. The fixed viewer probe records animation callback intervals. Repainting on demand can pass this probe without sustaining 60 fps in motion. Read the moving-camera windows alongside it. A separate paired game test and independent hardware evidence remain necessary for release.

## Outcome

P1 kept the original export and reused static shadows and vario imagery, but missed the viewer budget. P2 rendered on changes to camera, textures, projection, visibility and transforms. P3 additionally caches vector paths in metres, retains pixel widths and invalidates shadow depth on geometry changes. The P3 fixed frame passed at 16.7 / 16.7 / 16.8 ms and 35 pixels outside the LCD. New ranges measured 4.7 / 4.0 / 4.0 ms. Camera motion measured 50 / 33.4 / 50 ms. All three candidates passed 23 unit and 77 shared checks. Release rejected. No changes to the frozen mask, mechanical study, physics or stable release.

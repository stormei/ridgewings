# Isolated WebGPU weather comparison

This experiment leaves the simulator's package.json, package-lock.json, environment.js, game.js and normal Vite configuration unchanged. It is not connected to the normal flight UI or production build.

## Run

From this directory:

```sh
npm ci --omit=optional --legacy-peer-deps --ignore-scripts
npm start
```

Open http://127.0.0.1:4185/. Ctrl+C stops both test servers. The simulator's root dependencies must already be installed. Ports 4185 and 4186 must be free. The test server uses the Vite binary already installed in the simulator.

The experiment has its own lockfile and Three.js 0.184.0 installation, as required by @yong_three/three-clouds 0.1.3. The baseline uses the simulator's Three.js installation (0.185.1 when this was set up). Separate Vite processes and dependency caches keep the two versions apart. Do not install the fork into the root project.

## Molde + Arcus flight

Open <http://127.0.0.1:4185/molde.html> for the standalone WebGPU-only flight entry. See [controls, migrated features and limitations](molde/README.md).

## Compare

- Both: synchronized camera, sun direction, height, coverage input, output resolution, cloud render scale and temporal-upscaling toggle. Drag either view to look around, scroll for zoom, and use the below/base/inside/above presets. The optional bank motion uses the same function on both renderers.
- Current only / WebGPU only: pause the other renderer for manual inspection. Both mode shares GPU resources and is not a performance benchmark.
- Sequential benchmark: 5 seconds warmup and 15 seconds capture per renderer, with the other paused. Settings and camera input are locked during capture. Hiding the tab cancels the benchmark. Cancel restores both views.
- Download results JSON saves settings, browser identity, frame interval statistics, CPU submission statistics and available GPU samples.

The experiment requires actual WebGPU; it refuses a silent WebGL fallback. Missing WebGPU or the fork's required 32-texture limit produces an explicit error. It does not change browser flags or GPU permissions. Texture assets load from installed packages and the existing local STBN asset, rather than third-party texture hosting.

## Corrected comparison (adapter v2)

The live default keeps temporal upscaling enabled on both renderers. It does not fix blockiness by raising resolution or disabling the fast path.

- The GPU atmosphere context normally transposes a rotation-only world/ECEF matrix. This test uses a translated local frame, so webgpu.js supplies its full inverse. Previously cloud history was rejected because static cloud velocities were far outside normalized screen coordinates. Debug readback changed from a Y velocity around 10.57 to below 0.0001 at the inspected static samples.
- fork-patches.js reverses projection-space Y jitter so the raymarch samples the same top-left Bayer row selected by the WebGPU resolve. This removes the residual horizontal striping. Regression tests project all sixteen Bayer samples onto their expected screen pixels.
- The same transform moves the powder term onto direct sunlight, matching flight-atmosphere.js and preserving diffuse sky fill.
- The WebGL test publishes a serialized calibration snapshot when weather settings change. The GPU test mirrors actual cloud layers, optical parameters, coverage response, raymarch limits, light colors/intensities, sun direction, exposure and shadow-map budgets. Camera dragging does not repeatedly reset cloud history or resize buffers.
- GPU sky and cloud radiance use the same 10× scene conversion before one AgX tone map. The horizon color and transition follow the baseline. Terrain receives ordinary scene lighting and exponential fog instead of an extra Earth-scale aerial-perspective wash.

The fork's imported TypeScript graph is pinned in fork-src/ with upstream license and provenance. Local Vite transforms apply in both development and production builds; no installed dependency is patched. Keeping those files outside node_modules avoids immutable dependency caching hiding shader changes.

Run npm test in this directory for the numerical reprojection, Bayer-grid and direct-versus-diffuse lighting regression checks. The initial-above-clouds.json report predates these fixes and is not a valid performance comparison against adapter v2.

## What this measures

This compares the real, modified Flightline WebGL environment with an isolated WebGPU fork/atmosphere integration. It is not a matched-workload WebGL-versus-WebGPU API benchmark. Lighting and cloud sampling/optical settings are calibrated from the baseline. Noise textures, flight-specific shader customizations, cloud placement and the underlying atmosphere implementations still differ. A coverage setting of 50% is the same input, not necessarily the same visible sky fraction. The GPU receives the current renderer’s actual raymarch limits after selecting a quality preset; early termination and visible cloud content can still make executed work differ. The cloud layer spans 1,375–2,200 m in both scenes.

The baseline imports the actual environment.js, hides its water and disables soaring assistance. A lab-server-only Vite transform exposes its CloudsEffect so the test can force cloud scale and temporal upscaling. No simulator source is edited. It refuses to benchmark if volumetric initialization falls back to cloud cards.

The terrain is the same synthetic plane, mountain shapes and marker. Flight physics, real scenery, cockpit/canopy, water reflections and full-game frame times are outside this test's scope. The fork's ground-shadow parity requires companion fork atmosphere/core changes, so this first integration does not claim matching cloud shadows on geometry. Official atmosphere 0.19.1 is used with its ground albedo aligned to the WebGL default; the fork's cloud self-shadow and light-shaft paths run.

Frame intervals are paced by browser/display scheduling. A steady display-limited result does not show how much GPU headroom remains. CPU submission time is not GPU time. WebGL GPU samples use EXT_disjoint_timer_query_webgl2 around the entire update/render callback. WebGPU reports Three.js graphics and compute timestamp pools separately; these scopes are different, so they must not be treated as directly comparable total GPU costs. Unsupported timing remains null, not a made-up CPU-derived estimate. Initialization and compilation should settle during warmup, but check for stutter when comparing demanding settings.

Adapter v2 was visually checked below and inside clouds, with afternoon/evening lighting and synchronized bank motion, while temporal upscaling remained enabled. Cloud shapes and surface lighting are closer, but not pixel-identical. It remains an experimental integration rather than a claim of a finished visual or performance upgrade.

## Revert

1. Stop the lab servers (Ctrl+C in the npm start terminal).
2. Delete only experiments/webgpu-weather/ if the experiment is no longer wanted.

There are no simulator package changes to undo and no gameplay feature flag to reset. Do not use git reset or git clean to remove this experiment: the workspace contains unrelated user work.

## Sources and licenses

The unofficial port is https://github.com/ly05010419/three-geospatial and is published as @yong_three/three-clouds. Takram remains the author of the original implementation. The installed packages retain their license and copyright notices; the fork and original project use MIT licensing. The port discussion is https://github.com/takram-design-engineering/three-geospatial/discussions/113.

The verified adapter-v2 run is saved in results/matched-v2-below-clouds.json: 960×540 output, medium settings, 50% cloud scale, temporal reconstruction enabled, frozen weather, sequential 5 s warmup + 15 s capture per renderer. Both were display-paced near 60 FPS. This does not establish a WebGPU speedup; the separate GPU timing scopes and remaining visual differences still apply.

## Temporal stability (adapter v3)

The default Stabilize WebGPU clouds toggle blends reprojected, variance-clipped history into fresh Bayer samples instead of replacing them outright. It preserves the first complete 16-frame history cycle, rejects out-of-bounds history, and raises the fresh-sample weight during fast screen-space motion or significant opacity changes to limit trails. It adds no spatial blur or extra raymarch samples. Existing history-clipping limits remain in effect. There is still a temporal stability/responsiveness tradeoff; rapid turns and disocclusions can expose remaining artifacts.

Scene-depth sampling now reverses projection-space Y jitter when converting to top-left UVs, matching the ray sample at terrain/cloud intersections. Both changes are test-only transforms.

Measure static flicker runs the renderers sequentially with frozen weather and a stationary camera (2 s warmup + 2 s sample each). It captures 320×180 output samples without spatial averaging and compares adjacent frames in the upper 65% of the image. Image readback happens only in this diagnostic, never in the performance benchmark. The action disables bank motion for repeatability. It does not measure moving-camera shimmer or ghosting.

The before/after run in results/static-flicker-before-after.json reduced WebGPU mean luma variation from 0.2103 to 0.0928 (about 56%); the WebGL reference stayed around 0.154. These are scene-specific temporal-noise measurements, not a general quality or speed claim. Use the stabilization toggle for visual A/B checks and rerun performance benchmarks with the chosen setting. Prior adapter-v2 reports predate this filter.

## Molde shader/material migration

Open `/molde.html` for the isolated WebGPU flight and `/material-compare.html` for a synchronized original/ported Arcus shader comparison. See `molde/README.md` for shader coverage and limits. The Molde entry ports original physical-material hooks and raw acrylic shaders rather than replacing them with name-based approximate finishes. The original Standard fjord shader, terrain relief/grading, cockpit and instrument captures are retained. All three production FFT water modes are now available. Raw kernel verification is at `/fft-compare.html`, and the Molde weather comparison is at `/weather-compare.html`. Reflection clouds have an explicit 512² render size; the main weather lab retains its existing sizing.

## Full simulator WebGPU test entry

Open `http://127.0.0.1:4185/simulator.html?setup=1` with the existing `npm start` lab servers. This entry reuses the production planner, flight dynamics, tasks, input/audio systems and scenery loaders through an experimental Vite renderer boundary. It requires native WebGPU; renderer startup and runtime failures stop visibly rather than falling back to WebGL.

The current selectable aircraft are Arcus S, AS 33 Es, AS 33 Me, Discus-2b, imported Discus 2c and Eurofox 2K. All twelve departure locations are available: Aubenasson, Sisteron, Wasserkuppe, Omarama, Bjorli, Frya, Molde, Oppdal, Starmoen, Vågå, Voss and Schänis. Menus, model inspections, condition planning, the drop-off map and flight analysis use the original UI. The recorded-flight 3D path uses native wide-line materials.

The original aircraft ground-shadow copies and Molde/Bjorli shadow-frustum policies run on the native world light. Native material conversion retains the original physical-material hooks, raw shader arithmetic, normalized glTF attributes, skinning/instancing and live electrical-material controls. Particle batches use instanced quads instead of WebGPU's one-pixel points. The original lightweight cloud cards are available alongside volumetric clouds. Cloud advection follows simulator time and the WebGL wind rates, including aircraft/water reflection views. Water mode selections retain their FFT modes; saved fjord tuning uses the accepted bright-fjord optics. Inland water reverses only its own shoreline texture to register the original north-first raster with the native water UVs. Molde's regional coastline uses nine layers of one texture array to stay within the default sampler budget.

All source changes for this migration are under this experiment. New imagery caches, water preset service writes and benchmark reports also stay here; existing production imagery is read-only. Bad non-image API cache entries are rejected. The production simulator and the separate `/molde.html?water=video` reference remain available. The 17-file locked weather/water snapshot is checked in the regression suite.

Validation includes native startup at each departure, cockpit views for all six selectable aircraft, Arcus/Eurofox runway-tow setup, five AI soaring companions, a training-task start, return to setup, drop-off position adjustment/reset, and saving/replaying an actual Arcus flight. These are smoke checks, not every aircraft/location combination or a completed flight-dynamics acceptance suite. `/simulator/cloud-review.html` isolates the lightweight cloud cards for visual inspection.

This is a local development experiment. The promotional landing films and scenery-authoring studios have not been migrated or accepted as native WebGPU workflows. The default entry goes straight to the planner; its film link explicitly opens the original WebGL server. Deployment packaging for standalone aircraft inspection pages still relies on the development server's shared-source middleware. The successful lab build is not a deployment/asset-closure guarantee.

Exact WebGL visual parity and a sustained 60 FPS across the full simulator are not established. First-use shader compilation and scenery streaming can stall; performance must be measured after warmup with the view visible, since the original adaptive scaling pauses in background tabs. The full-simulator reflected cloud view uses 256² output and 128² raymarching, with the existing terrain-reflection resolution and full-rate wave/glitter shading retained. GPU timer support is reported as unsupported when unavailable; CPU submission time is not relabelled GPU time.

To revert, return to the original WebGL server and stop using `simulator.html`; no production renderer switch or asset conversion needs undoing. Preserve unrelated workspace changes when removing the experiment.

Current acceptance status is recorded in `results/full-simulator-migration.json`. The staged Molde runway scene exposed severe rendering stalls before moving tow physics starts; browser tow motion and sustained full-scene performance remain open. The actual Arcus/Eurofox first-five-second physics integration and the existing tow suite pass separately. `?towdebug=1` enables bounded first-frame render/physics tracing for this investigation.


Molde runway performance investigation (7 December 2026): native atmospheric
capture caches are separated, opaque shadow work and cubemap mip generation are
trimmed, and opaque Eurofox components use native geometry batching. The live
Molde/Arcus runway tow advanced to 9.77 simulation seconds, 28.28 knots, with an
unbroken rope and finite tension. Full-effects samples were 7.6–8.7 FPS in the
Codex webview: **the 60 FPS target remains unmet**. Planar capture and main-pass
submission remain expensive. This is not a completed performance migration.
See `results/molde-runway-performance.json` for measured evidence and limits.

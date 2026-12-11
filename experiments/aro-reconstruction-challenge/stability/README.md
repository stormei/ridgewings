# Årø rendering stability retest

The [Phase 2 regularized asset](../phase2/evidence/candidate-02/aro-airport-envelopes.json) is frozen at SHA-256 `44778980f30048ef4f4aefd10b27ffc9473327ce8a719ac91d04c9262a4dc2a4`. This retest uses the existing [approved gates](../README.md#proposed-acceptance-criteria), eight fit cameras and 1280 × 720 DPR 1. The stable airport model and gameplay scene are isolated from the run. Reserved access depends on the complete fit gate.

## Baseline result

The initial C01/C08 repeat and the full eight-view control both met the absolute rendering limits. The full control produced 24 accepted windows with no stalls greater than 50 ms and no WebGL errors. Per-view median p95 intervals were 16.7–16.8 ms, median p99 was 16.8 ms in every view, and median CPU-submission p95 was 4.4–6.6 ms. In C08 the repeated capture rendered 1,092 draws and 4,715,581 triangles at 16.7 ms p95. The equivalent Phase 2 control used the same draw and triangle counts and ran at 33.4 ms p95. The cache audit found 206 elevation tile URLs with the same SHA-256 values as Phase 2. [Sentinel repeat](evidence/sentinel-control-performance.json) · [Eight-view control](evidence/baseline/performance.json) · [Elevation hashes](evidence/elevation-cache.json).

The earlier slow C08 control had gaps above 25 ms in 790 sampled frames across three windows. The original-airport C01 retry transitioned mid-run from 719 captured frames to 654 and 542 with the same draw and triangle counts. Submission cost rose in the slower windows. These controls establish a runtime timing change with the unmodified geometry. Chrome also emitted the same headless macOS display-link initialization error on the fast replay, so that log cannot distinguish the slow and fast runs by itself. [Phase 2 raw C01 control](../phase2/evidence/baseline/c01-control-retry-browser.json) · [Chrome diagnostic](evidence/display-link-diagnostics.log).

## Regularized candidate retest

The retest preserved the archived builder and envelope bytes and used the same Chrome process, cached tiles, fixed cameras and Vite configuration as the control. The candidate passed frame p95, frame p99, stalls, draws and triangles at every view. Median p99 was 16.8 ms throughout, there were zero stalls over 50 ms, and submitted triangles rose by at most 1.07%. All previously measured fit geometry gates passed with the unchanged candidate. C04 exceeded the 15% relative CPU budget, so the candidate stayed in fit and the four reserved views and spatial data stayed sealed.

| Fit view | Control frame p95, ms | Candidate frame p95, ms | Control CPU p95, ms | Candidate CPU p95, ms | CPU cap, ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| C01 | 16.7 | 16.7 | 5.2 | 5.4 | 5.980 |
| C02 | 16.7 | 16.7 | 5.3 | 5.5 | 6.095 |
| C03 | 16.7 | 16.8 | 4.4 | 5.0 | 5.060 |
| C04 | 16.705 | 16.7 | 4.9 | **5.8** | **5.635** |
| C05 | 16.7 | 16.8 | 5.3 | 5.4 | 6.095 |
| C06 | 16.7 | 16.8 | 5.3 | 5.41 | 6.095 |
| C07 | 16.8 | 16.8 | 5.6 | 5.9 | 6.440 |
| C08 | 16.7 | 16.7 | 6.6 | 7.1 | 7.590 |

C04 candidate windows measured CPU p95 of 5.81, 5.60 and 5.80 ms. The control measured 5.40, 4.20 and 4.90 ms. The candidate submitted 441 draws and 3,208,928 triangles against 443 and 3,178,566 in the control. This is a 0.96% increase in triangles. [Candidate timing windows](evidence/candidate-02/performance.json) · [Full fit gate results](evidence/candidate-02/fit-gates.json) · [C04 control render](evidence/baseline/C04.png) · [C04 candidate render](evidence/candidate-02/C04.png).

## Timing diagnosis

After the scored replay, both scenes ran a focused profile in reverse arm order with sparse asynchronous WebGL GPU queries and separate browser-thread measurements. In the two valid C04 windows per arm, render-submission p95 was 5.5–5.7 ms in the control and 5.6 ms in the candidate. Window GPU medians were 12.70–12.86 ms in the control and 11.68–12.57 ms in the candidate. Both arms also saw a C04 scenery-update p95 of about 2.4 ms in the middle window. One C04 window per arm finished within three frames of a terrain update and failed the additional diagnostic readiness check. The six C08 windows all qualified and ran at 16.7–16.8 ms frame p95.

The profiling replay exposed intermittent terrain and scenery work around the fixed camera and found comparable C04 render-submission costs for the two scenes. The older 30 Hz pacing excursions did not recur, and their triggering condition remains unresolved. The additional probe and its two invalid windows are recorded separately from the official gates. The original airport builder and scoring runtime were restored in the disposable scene after the test. All 18 focused airport, urban, terrain and frame-statistics Node checks passed. [Timing diagnosis](evidence/timing-diagnosis.json) · [Raw original probe](evidence/diagnostic/baseline.json) · [Raw candidate probe](evidence/diagnostic/candidate.json).

## Replay configuration

Reuse the disposable Phase 2 scene and its benchmark profile from the [Phase 2 report](../phase2/README.md#rendering-control). Keep the same loopback origin for the frozen browser elevation cache. Start a disposable headless Chrome process using the [initial replay command](../REPLAY.md#stage-and-serve) with `--disable-background-networking --disable-renderer-backgrounding --disable-backgrounding-occluded-windows` and the preserved disposable cache profile. Keep a single active benchmark page. Use the same process and flags across both scored arms.

Audit the cached terrain before and after with [cache-manifest.mjs](../phase2/cache-manifest.mjs). The [calibration capture runner](capture-arm.sh) uses C01–C06 in one tab and C07–C08 in a fresh tab, each with three 12-second windows after a five-second settled warm-up. The capture combiner checks the view sequence, complete WebGL counters, settled state, viewport, render scale and GPU identity. Restart isolated Vite after swapping the airport builder because file watching is disabled. Verify the original builder against the repository and the candidate builder and envelopes against their [archive hashes](../phase2/evidence/candidate-02/sha256.txt).

The optional diagnostics use [the timing split](instrument.mjs) in the disposable scene. Asynchronous GPU timer queries, where present and valid, measure the work inside the render call. Phase durations measured on the browser thread include submission and can include GPU backpressure. Profiled windows are diagnostic and kept outside the scored capture.

## Visual fidelity

The regularized mesh is a geometric improvement to six airport buildings. The fixed profile deliberately renders a neutral ground tile. In C08 that leaves large, uninterrupted ground areas around the runway and removes the appearance cues that distinguish paving, maintained grass and tree cover. C02–C04 can verify the terminal and hangar silhouettes, but the available photograph and point cloud support few claims about modern glazing, façade finish or small roof fixtures. The comparison can substantiate progress toward a high-fidelity airport scene through those specific features.

Evaluate a high-fidelity scene with a separate matched visual profile once the geometry clears its gates. Use licensed and registered ground coverage to quantify runway, apron and shoreline offsets. Use permitted current ground photography to document the terminal façade and hangar materials, and reapportion the existing transfer and texture limits before adding detail. Keep a native approach capture for vegetation transitions, material repetition, shoreline seams and visible LOD changes. Phase 1 found imagery metadata at the site, with permissions for the relevant orthophoto products still unresolved. [Phase 1 evidence and rights register](../README.md#reference-register).

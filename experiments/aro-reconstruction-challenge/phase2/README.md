# Årø Phase 2 reconstruction

**Result · Two isolated candidates measured and rejected at the rendering gate. The original airport remains the fallback.**

This experiment uses the approved [Årø boundary and Phase 1 gates](../README.md#proposed-acceptance-criteria). Candidate assets are evaluated in the disposable Molde scene. The stable gameplay loader and airport models remain the deployment fallback.

## Rendering control

The Phase 1 capture could not qualify the graphics gate. Chrome reported sampler errors and the terrain shader exceeded its 16 fragment texture-unit limit. The Phase 2 compatibility patch packs the same nine terrain coastline rasters into one WebGL array by reusing Flightline’s existing shoreline-array helper. Pixel values, shoreline coordinates, tile selection, terrain elevation and terrain topology are retained. The comparison profile uses clear performance clouds, BasicShadowMap, standard water and disabled optional shoreline photo blending. Both arms retain the neutral imagery tile, fixed cameras, fixed sun, 1280 × 720 DPR 1 and the existing Molde runtime.

A fresh Vite server is required after switching source files in the disposable tree. The isolated server has file watching disabled, so restarting Chrome alone can leave Vite’s transformed source cache active. Confirm the phase version in the transformed source and record its hash before capture. Each approved performance window starts after 5 seconds of settled rendering. Capture 3 × 12 seconds for each of C01–C08. The original six-view tab reached a debugger deadline before C07. Use a fresh tab for the two approach views and repeat that same grouping in the candidate arm.

All 24 windows in the combined baseline completed with zero WebGL errors and full-frame draw and triangle telemetry. C01–C07 had median p95 frame intervals of 16.7–16.8 ms. C08 rendered cleanly and had median p95 intervals of 33.40 ms with CPU-submission p95 of 24.47 ms. Its fresh-tab probe also exceeded the approved limits. Disabling dynamic shadows reduced C08 draw calls from 1,092 to 927 and submitted triangles from 4.72 M to 4.56 M, while p95 remained 33.3 ms. This probe was excluded from the fixed comparison profile. [Full baseline](evidence/baseline/baseline-performance.json) · [C08 shadow-disabled diagnostic](evidence/baseline/c08-no-shadow-probe.json).

## Evidence and isolation

The roof oracle uses Bilde Molde Åndalsnes 2026 project 6648, acquired 26 August 2026 and released CC BY 4.0 with Geovekst credit. Four COPC tiles intersect the fit buildings. The staged table keeps only 0.5 m cell medians from points inside each fit footprint, with inward 0.75 m clipping, at least three returns per cell and a published datum of NN2000. These are photogrammetric surface observations. The metadata and product report do not establish surveyed wall lines, every obstruction height or current façade details. Footprint placement retains the project’s OSM lineage and attribution. [Geovekst point-cloud report](https://hoydedata.no/LaserServices/REST/DownloadPDF.ashx?projectId=6648) · [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright).

The numerical fit runs with the [verified read-deny profile](evidence/fit-only.sb), a fit-only point table and the deployed baseline mesh. Preflight tested the reserved manifest, unmasked DTM and full terrain grid for read denial. The fitter’s loopback access also failed as intended. The capture process provides a separate browser measurement channel for the fixed simulator views.

The four COPC downloads totalled 176,039,095 bytes. The [fitting table](evidence/roof-inputs.json) records archive SHA-256 values, 32,504 usable roof cells and the credited licence. The published tile-level coverage and planar fitting support local roof shape and placement analysis. Source and model coordinate transforms are explicit. Unobserved façade heights and the tower’s shaft under the cupola are inferred from the retained envelope and adjoining measured surfaces.

![Measured surfaces of the six fit buildings](evidence/fit-roof-measurements.png)

## Trial 01

The first candidate kept the source wall outlines and fitted a 2 m envelope mesh from the 0.5 m point-cloud table with a 0.65 m interpolation bandwidth. Blender 5.2.1 validated the triangulated volumes before export. The tower cupola was separated from its lower service roof. The aero-club hangar received a 0.696 m foundation extension beneath the existing wall line. The largest sampled gap at that hangar fell from 0.816 m to 0.120 m. The highest gap across the six assets was 0.238 m. All 435 fit terrain checkpoint residuals matched the baseline because the terrain was unchanged.

Median absolute top-surface p90 residual fell from 2.462 m to 0.065 m, and median centred roof-profile RMSE fell from 1.236 m to 0.360 m. The fit passed the numeric geometry and contact checks. In C04, the larger hangar acquired a visible sawtooth eave where the irregular point fit met the wall edge. In C02, a few sharp terminal roof facets became visible against the sky. The candidate also failed the performance gates in C01, C03, C06 and C07. C08 passed on this run even though the unchanged baseline C08 exceeded its timing limits. This variability persisted with identical SHA-256 values for all 206 cached elevation tiles. Trial 01 was rejected. [Fit measurements](evidence/candidate-01/cloud-fit.json) · [Gate results](evidence/candidate-01/fit-gates.json) · [C04 hangar render](evidence/candidate-01/C04.png).

## Trial 02

The second candidate regularized the hangars using cross-sections fit on the measured roof samples. It used robust planes for the low service roofs and a wider interpolation neighbourhood for the terminal. The visibly irregular eave in C04 became a more continuous curved roof. Some facet highlights remain, and the 2015 oblique photograph cannot establish present-day façade finishes or the exact terminal roof fixtures.

![Fixed-camera comparison of the baseline, first fit and regularized fit](evidence/roof-comparison.jpg)

| Fit metric | Clean baseline | Trial 01 | Trial 02 | Approved fit condition |
| --- | ---: | ---: | ---: | --- |
| Six-building median absolute roof-height p90 residual | 2.462 m | 0.065 m | **0.116 m** | Improve ≥30% |
| Median centred roof-profile RMSE | 1.236 m | 0.360 m | **0.476 m** | ≤0.55 m |
| Aero-club hangar maximum terrain-contact gap | 0.816 m | 0.120 m | **0.120 m** | ≤0.25 m |
| Maximum terrain-contact gap across the six | 0.816 m | 0.238 m | **0.238 m** | ≤0.25 m |
| Terrain p95 absolute elevation residual, 435 fit points | 1.522 m | 1.522 m | **1.522 m** | Unchanged terrain p95 regression ≤0.10 m |
| Mapped building coverage | 244/246 | 244/246 | **244/246** | ≥99% |
| Audited fit triangles | 27,186 | 37,982 | **37,982** | No invalid triangles |

Trial 02’s signed roof p90 residuals for terminal, main hangar, aero-club hangar, control tower, operations hall and small apron building were **−0.11, +0.12, +0.12, −0.57, −0.06 and −0.04 m**. The median error decreased 95.3% against the fit cloud. The same cloud supplied the fitting observations, so these values measure fit quality. The terrain geometry was untouched and the 435 sampled values agreed exactly. The new footing lowered the aero-club wall bottom by 0.696 m while preserving its horizontal outline. Both trials retained all six priority IDs. Each Blender component was closed and manifold. The export adds roughly 0.61 MiB of mesh data and no new texture images.

The footprint measurement initially lost the terminal and operations hall sections where it discarded legitimate short edges created by millimetre rounding. The correction evaluates shared edges in a consistent direction and retains every distinct rounded edge. I reran all three geometry assessments with this procedure. The terminal’s largest centroid difference against the mapped outline is 0.883 m in all three arms. Its elevated link and the ground-level slice describe different envelopes. Aggregate placement and coverage gate outcomes were unchanged.

All eight fixed views in each trial rendered with no WebGL errors. Trial 02 failed the timing or stall limits in C01, C02, C03, C04, C05 and C07. Its C01 median p95 frame interval was **33.4 ms** versus **16.7 ms** for the original clean baseline, and CPU-submission p95 was **23.1 ms** versus **5.2 ms**. By contrast, both candidates passed at C08, where the original clean baseline had p95 **33.4 ms**. These measurements establish failed gates and run-to-run variation. They leave the underlying cause of the timing shifts unresolved. [Trial 02 measurements](evidence/candidate-02/cloud-fit.json) · [Trial 02 timings](evidence/candidate-02/performance.json) · [Trial 02 gate results](evidence/candidate-02/fit-gates.json) · [Exported experimental meshes](evidence/candidate-02/aro-airport-envelopes.json).

## Disposition

After restoring the original airport in the disposable scene, the first C01 control replay timed out while waiting for terrain to settle. A fresh Chrome process completed all three C01 windows. The replay returned median p95 frame intervals of 33.3 ms, p99 of 33.4 ms and CPU-submission p95 of 15.7 ms. The p95 draw and triangle counts matched the original C01 baseline across all three replay windows at 812 calls and 2,976,915 triangles. This control independently exceeded the timing caps with the original airport installed. The scored baseline and candidate results retain their original windows. [Readiness timeout](evidence/baseline/c01-control-timeout.json) · [Fresh Chrome replay](evidence/baseline/c01-control-retry-performance.json).

Two of the six budgeted candidates were built and measured. The roof and contact changes met the fit thresholds in both trials. Neither candidate qualified on render timing, and the C01 replay confirmed timing instability with the original airport in place. Both experimental candidates are preserved with their source hashes and render evidence. The four reserved views and spatial reference blocks remain sealed because the fit stage selected no candidate.

The original airport model passes all 18 targeted Node checks. The experimental candidate passed the footing-aware geometry test and an isolated Vite bundle check. The bundle check compiled the application modules with public asset copying disabled. The candidate was also exercised through the actual isolated airport loader in all eight fit captures. [Stable tests](evidence/candidate-02/stable-verification.tap) · [Footing test](evidence/candidate-02/airport-verification.tap) · [Bundle check log](evidence/candidate-02/vite-build.log) · [Trial 02 hashes](evidence/candidate-02/sha256.txt).

## Reproduction

1. Recreate the disposable Phase 1 scene from [the replay instructions](../REPLAY.md). Apply the Phase 1 instrumentation and [the Phase 2 rendering profile](baseline-profile.mjs). Use the captured browser route exactly and restart Vite after each candidate change.
2. [Prepare the fit corpus](prepare-fit.py) using the frozen four-tile source manifest, authorized COPC tiles, the preserved NHM DTM export and the fit building IDs. Keep the unmasked source files outside the capture server and unavailable to the fitter.
3. Capture the baseline and candidate with [the browser runner](../capture.mjs), `ARO_WARMUP_MS=5000`, `ARO_SAMPLE_MS=12000`, three repeats, and the staged `ARO_CONTACT_POINTS`. Combine capture groups with [combine-captures.mjs](combine-captures.mjs). The analyzer checks for clean runs and full-frame counters.
4. Fit envelope surfaces with [fit-envelope.py](fit-envelope.py), verify and export components with Blender using [export-envelopes.py](export-envelopes.py), and load the exported geometry into the disposable builder with [install-candidate.mjs](install-candidate.mjs). The fitted model uses the same horizontal source rings and adds a foundation extension where the render sampler verifies a gap.
5. Measure rendered-placement metadata and compare with [compare-cloud.py](compare-cloud.py), [measure.py](../measure.py) and [gates.py](gates.py). Promote a candidate to reserved evaluation only after freezing the asset, source, replay and fit-result hashes.

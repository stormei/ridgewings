# Measurement and acceptance protocol

The project precedent is [flight-dynamics-engineer](../../flight-dynamics-engineer/SKILL.md) and [the AS 33 controlled recovery experiment](../../../../experiments/as33-calibration-challenge/README.md). Apply its frozen inputs, measured baseline, preapproved gates, bounded search, per-trial evidence and post-selection validation. Its reserved speeds came from the same manufacturer curve and the same conversation designed both phases. Describe shared provenance and any access by the tuning process when judging the strength of geographic validation. Use independently acquired evidence where possible.

## Run manifest and evidence register

Record the AOI polygon and buffer, target epoch, requested features, intended views and detail level, site origin, horizontal and vertical CRS and units, terrain datum and geoid conversion, axis order, and the transform to simulator coordinates. Check at least enough noncollinear control points to reveal a translation, scale or axis error. Record height conventions such as ellipsoidal, orthometric, relative to ground, eave, and ridge. Check raster pixel centre versus edge, NODATA, units, seams and interpolation.

For each dataset or photo, record an ID, title, publisher or photographer, version or tile IDs, authoritative URL, acquisition date or range, retrieval date, bounds, CRS and datum, native resolution or point density, published accuracy and local uncertainty, gaps, and content hash where available. For photographs record view direction, camera information or known control points if available, and alignment uncertainty. Record the applicable licence or permission and a terms link, required credit, permitted uses, and any restrictions on private storage, analysis, deriving models, texture use and publishing outputs. Public availability does not establish permission. When permission is unresolved, leave the source out of the affected operation. Keep reference-only material out of textures, public previews and shared reports unless those uses are permitted.

Prefer authoritative surveys and original observations. Look for official terrain and surface products, cadastral or open footprints, dated orthophotos, point clouds and photographer-authorized images. Cross-check contradictions for epoch, datum, coverage and source lineage. Record geoprocessing commands, versions, parameters, resampling, exclusion masks and derived hashes. Resolution, grid spacing and positional accuracy are distinct.

For each consequential property, record asset/feature ID, property, value or range, unit, evidence ID, method and uncertainty if supportable. Assign one evidence class.

- **Measured** means a direct observation or a reproducible computation from verified measurements with traceable inputs and stated limitations. Record the height statistic and source pair when deriving heights from aligned DSM and DTM. Check returns, vegetation, roof edges, date mismatch, and minimum coverage.
- **Inferred** means a model-based interpretation such as untagged roof type, estimated storey height, or colour interpreted from a photograph. Record the basis, bounds and any procedural fallback used.
- **Unknown** means the evidence cannot support a value. Leave the factual field unknown and record any display placeholder separately.

Keep fit and reserved cases disjoint by feature or spatial block where plausible. Prefer independent surveys, acquisition dates consistent with the target epoch, or independently registered camera views. Keep reserved reference values, rendered comparisons and view results unavailable to the fitting process. Record how this separation was enforced and checked. A camera from a new angle can test visual generalization while sharing the same underlying survey. Disclose that dependency. If sufficient reserved evidence is unavailable, record reduced coverage and seek approval for a narrower claim before tuning.

## Fixed cameras and baseline

Store a machine-readable record per view with ID and fit/reserved designation, route and mode, world eye and target or orientation and up vector, projection type, FOV and axis or orthographic extents, clipping planes, viewport, device pixel ratio, render scale, and expected visible features. Preserve absolute camera poses relative to the fixed site origin. If using a terrain-relative editor view, resolve heights from the baseline and save the resulting absolute pose. Include map alignment, representative approach and ground or oblique detail when relevant. For photo comparisons record registration, lens or crop assumptions, occlusions and whether a match is approximate.

Freeze time, lighting, weather, exposure, vegetation state, streaming/LOD policy, animation seed or tick, scene options and camera controls where relevant. Wait for assets, terrain grounding, tile/LOD convergence and the configured render state. Capture any unexpected fallback, missing request or timeout explicitly. Record runtime, OS, browser, renderer, GPU and graphics backend, power and focus state, viewport, DPR and settings. Use the same inputs and capture protocol for baseline and candidates, with separate cold load checks where useful.

## Metrics, approval and iteration

Specify each gate's case, measurement command, data split, sample region, units, threshold, direction, uncertainty, minimum coverage, aggregation, and handling for missing data. Report geometry in a common metric CRS. Choose metrics relevant to the discrepancy.

| Domain | Candidate measurements | Comparison controls |
| --- | --- | --- |
| Terrain | Signed vertical residuals, bias, RMSE or percentile absolute error, slope and seam deltas, runway grade, render versus physics ground, and object contact | Sample matched positions against independent checkpoints, report sample count and invalid or filled locations, inspect edge and steep terrain separately. |
| Buildings | Footprint intersection over union, outline distances in metres, centroid offset, height/eave/ridge residuals, roof orientation and terrain contact | Match stable feature IDs and epochs. Separate unmatched objects, occluded areas, and inference-only properties. |
| Visual | View-indexed discrepancy records for silhouette, occlusion, seams, texture scale, repetition, material response and colour | Use overlays or calibrated landmark reprojection where appropriate. Pixel differences can detect render changes under identical conditions. Geometric accuracy claims require independently established scale, reference registration and uncertainty. Describe AI observations with locations and supporting images. |
| Performance | Frame-time median and p95, stalls and 1% low FPS, draw calls, triangles, texture or geometry counts, load times and bytes where relevant | Use explicit warm-up and repeated timed samples, matched hardware, settings and foreground state, and report run variation. Separate CPU work and submission from GPU timer-query results. Mark unavailable or invalid timings. |

Use baseline variation and source uncertainty when proposing tolerances. Ask for human approval of hard gates, comparison protocol, held-out cases, maximum attempted candidates, elapsed runtime and resource ceilings such as compute, storage, download and any spend. Keep a compact ledger of elapsed time and each attempt, including invalid attempts and retry cost.

For each candidate, log the hypothesis and evidence, files and parameters changed, deterministic commands, versions and seeds, asset and export hashes, raw measurements and comparable renders, exceptions and gate disposition. Diagnose input, setup and test failures before interpreting deltas. Do not accept a candidate with missing mandatory measurements, regressions beyond approved limits, or failed runtime integration. Rank candidates using predefined fit criteria and regression gates. Freeze the selected inputs and assets, then run the reserved protocol. Record the reserved outcome even if it invalidates the selection.

## Engineering report

Include the scope, disposition, approved criteria and budget consumed, isolation and reproducibility instructions, source and rights register, evidence classes and uncertainty, fit/validation split and independence limits, baseline and candidate comparison by case and gate, matched renders and discrepancies, performance setup and variability, rejected attempts with reasons, and final reserved results. Link the approved-for-sharing artifacts, raw outputs, manifests, commands, and affected regression and integration results. Report unavailable evidence and unverified properties. Identify the selected asset hashes and provide the baseline restoration path. Keep experimental evidence and restricted references in their permitted locations.

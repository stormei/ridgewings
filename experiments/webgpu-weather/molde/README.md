# Molde / Årø + Arcus WebGPU flight

Run `npm start` from `experiments/webgpu-weather`, then open <http://127.0.0.1:4185/molde.html>. It starts paused in a trimmed 58 kt free flight near ENML. Click **Fly Arcus**. Arrow keys control the stick, A/D rudder, Space airbrakes, G gear, and P pause. Click the canvas after adjusting a form control to return keyboard focus. Reset restarts the launch.

The view selector provides chase, orbit, front/rear cockpit, airport and low fjord views. Drag/scroll for orbit and zoom; in either cockpit drag to look and scroll to change field of view. Canopy, gear, cloud coverage, water wind and reflection controls are available. Water wind controls the wave spectrum only; flight launches in still air.

## Migrated components

- Existing Molde elevation raster, shoreline mask, georeferenced near/far imagery (65 tiles), surveyed 2,220 m runway and six mapped airport buildings, plus nearby city landmarks.
- Production Standard fjord material translated from its original GLSL hook into TSL: wave packets, wind lanes/catspaws, derivative filtering, lost slope variance, roughness, dense reflection filtering and body/sun grading. Planar terrain capture is 768² and clouds 512² with the production 1.18 overscan; all captures use the same WebGPU device.
- Original Arcus LOD0 asset, cockpit assets, AO/textures, two crew, moving surfaces, canopy, instruments and wing flex. Runtime material conversion translates the original gelcoat/contact atlas, carbon panel/apertures, sidewall grain, cloth/metal/rubber/bellows relief, animated crew deformation and both acrylic shaders into node materials. Original seat-specific instrument and panel captures, sky reflections, wear, Fresnel and 4 mm screen-space transmission are retained. The original model file is unchanged.
- Existing Arcus JSBSim aircraft XML and trim solver, fixed 120 Hz integration, interpolated visual pose and terrain elevation updates.
- Stabilized Takram fork atmosphere/clouds, separate aircraft foreground pass and cockpit near plane, native WebGPU lighting/shadows and atmospheric environment map.

This is a separate flight entry. The production planner, normal simulator entry, package dependencies and WebGL implementation are untouched. Rollback is to stop the experiment and remove `experiments/webgpu-weather`; shared source assets were read only.

## Limits and verification

There is no WebGL fallback: HTML and offscreen WebGL context creation is rejected, renderer initialization requires a real WebGPU backend, and scene materials are audited as node materials. The status panel reports imagery availability and the DOM exposes flight/render diagnostics. Canvas 2D is still used for map decoding and instrument textures.

The water selector includes Standard, Realistic (two independent JONSWAP FFTs), Advanced and Reference (two Phillips FFT fields). Their original production source is adapted only by the experimental Vite transform; all evolution, butterfly and moment passes use native WebGPU node materials. No CPU FFT or per-frame readback is used in flight. Shader arithmetic is translated from the source hooks, and missing include stages fail loudly. Backend shading, shadow filtering and atmospheric implementations can still differ; whole-scene visual identity has not been established. The separate cloud reflection is lower resolution than the main sky. The new entry does not migrate production tow launches, thermals, navigation/planner, multiplayer or the full flight HUD. It is not a claim of full-simulator parity or a measured performance gain over WebGL. Remote imagery can fail or be slow; local height-based terrain remains available.

Imagery and mapping retain the existing project's ESRI, Kartverket and OpenStreetMap sources/attribution. Public assets are served from the root public directory during development; the experimental build deliberately does not copy the large asset tree. A hosted build needs the same public asset paths and allowed imagery access.

Open `/material-compare.html` for synchronized original WebGL / ported WebGPU Arcus material renders. It uses the same camera, assets, lights, sky probe, HDR target, exposure and AgX output. Front/rear/exterior and daylight/shaded modes are available. The HDR error includes the background, so it must be reviewed alongside the images; it is not a per-material accuracy score or performance benchmark. This fixture exercises the non-screen-composite canopy path, while the flight scene exercises the HDR/depth transmission compositor.

Run `npm test` for cloud reconstruction, Molde map/runway and shader translation regressions; `npm run build` verifies all experimental entry points. The root `tests/arcus-flight.test.mjs` validates the shared JSBSim model.

The revised 2026-12-06 material run is saved in `../results/molde-material-parity-v2.json`: six daylight/shaded views, no non-finite HDR channels, whole-frame relative mean RGB differences of 0.073–0.339%. The front daylight average dropped from 2.18% to 0.312%. These averages include matching background pixels and do not establish pixel identity or whole-weather parity. The earlier run remains in `molde-material-parity.json` for comparison.

## FFT and weather parity checks

`/fft-compare.html` runs the original WebGL kernels and native WebGPU kernels at identical size, seeds, inputs and time, then compares the raw half-float fields. At t=12.5 s the Phillips fields matched exactly on this machine and the JONSWAP field had relative RMS error 0.0000562, with no non-finite channels. These are kernel results, not a whole-water or performance score.

`/weather-compare.html` provides matched Molde site/camera/coverage views below, inside and above clouds. The GPU entry uses all four procedural noise fields exported from the actual WebGL implementation and the captured settings in `weather-reference/calibration.json`. Distribution bending, regional clustering, channel coverage, fixed weather LOD, stable erosion and cloud aerial blending are test-only fork transforms enabled by a flight-weather uniform; the existing weather lab keeps its own settings. To regenerate the local reference, open the explicitly labelled WebGL `/experiments/webgpu-weather/molde/weather-export.html` on port 4186. The baseline-only export endpoint writes only the five fixed reference filenames. Flight itself creates no WebGL context.

The aircraft now follows source sky-light colours, regional direct/diffuse weather response and cockpit exposure. Foreground shadow filtering composes model-to-shadow on the CPU, uses geometry normals for bias and matches WebGL's bottom-left PCF sample rotation. The world uses the source low-altitude aircraft shadow copies and Molde building-shadow footprint.

The flight sky, probe and water reflections now share the original horizon tint, solar disc and ground contribution. Atmosphere LUT generation completes before the permanent IBL capture. The original HDR sun-visibility probe and glare/veil/aperture/ghost/metering shaders are also translated through a test-only source adapter, before one final AgX output. Cloud globe UVs use an algebraically equivalent rationalized form that avoids cancellation near this tangent frame's origin; this removes extra WebGPU clouds and coordinate banding. History clears with transparent alpha to avoid black Bayer grids during reconstruction warm-up. WebGPU retains the anti-flicker history filter, so some fine cloud edges remain softer than WebGL.

FFT numbers and method are saved in `../results/molde-fft-parity.json`; source weather assets and hashes are recorded in `weather-reference/provenance.json`. The weather comparison also includes world-coordinate debug, temporal reconstruction and sun-facing views. Comparisons are visual checks at a fixed afternoon, site and weather preset, not a claim of pixel identity across every weather condition.

The paired weather review is recorded in `../results/molde-weather-visual-review.json`. Pause weather renders before timing the flight scene; running multiple GPU scenes also delays idle-scheduled atmosphere initialization and is not a fair FPS comparison.

## Native FFT performance revision

The default inverse FFT now uses two native WGSL compute dispatches per field, replacing fourteen full-screen butterfly draws. Each workgroup holds an entire row/column and preserves the original per-stage half-float render rounding, spectra, evolution, moments, mip chain, size and update cadence. The old GPU raster path remains available with `?fftRaster` for comparisons. There is no CPU FFT, flight readback, resolution reduction or WebGL fallback.

`/fft-compare.html` includes a sequential WebGL / previous WebGPU raster / new WebGPU compute timing button, plus a full-field 128² unit-impulse check. The 2026-12-06 warmed, GPU-completion batch measured about 1.54–1.56 ms per two-field update on the old GPU port and 0.47 ms on the compute port (~3.3× for this workload); median CPU submission dropped from ~0.3 to ~0.1 ms. Seeded numerical differences remain at the earlier values (Phillips exact, JONSWAP relative RMS 0.0000562). Results and methodology are in `../results/molde-water-performance.json`. These numbers exclude whole-water shading/reflections and do not establish an FPS ratio.

The flight reuses a single world shadow update across mirror and main views. Raw mirror captures no longer build an unused mip chain; final reflection mips remain. Standard skips the unused separated-terrain pyramid, and captures stop when the water bounds are outside the camera frustum. Reflection output sizes and cloud budgets are unchanged. The weather comparison settles a static preview by default and requires **Resume weather renders** for continuous work, preventing two background weather scenes from competing with the flight.

Use `/molde.html?waterProfile` for opt-in CPU stage submission diagnostics and GPU timeline queries, with a rendering pause button. Zero timestamp results are marked unavailable; CPU submission is never presented as GPU shader duration.

### Video lake reference

Open `/molde.html?water=video` for the isolated **Video lake · FFT** preset and water-level orbit camera. Select any existing Water mode to revert immediately. This does not write browser defaults or touch production WebGL water.

Reference: [AvAngel’s MSFS 2024 floatplane video](https://www.youtube.com/watch?v=TM8mD6aZIpE), inspected around 5:12–5:15 and 15:50–15:57. Observed small overlapping ripples, readable but broken terrain reflections, and little visible base-surface foam. The preset uses the existing native two-field Phillips FFT with reduced long-wave slopes, shorter wavelengths, broader directional spread, slower animation and weaker wind patches. Its reflection filter preserves more terrain detail while retaining derivative minification. Parameters are artistic estimates; the clip does not establish wind speed, wave dimensions, or proprietary shader internals.

This is an initial appearance approximation in Molde, not a pixel match to the lake, weather, terrain, exposure or sun in the video. With 3D crests disabled the surface is flat; floatplane wakes, spray, shallow lake-bed imagery and shoreline bathymetry are not implemented by this preset.

Validation: 30 existing tests and production build pass. Live native WebGPU evaluation: approximately 60 FPS in Water level and Fjord detail; 0 WebGL attempts; no console errors; switching Reference → Video works. Both modes use 17 render calls per frame including 2 FFT render passes and 6 reflection passes in this view. GPU timestamp results remain unavailable, so CPU submission measurements must not be interpreted as GPU timings.

Video lake refinement: gentler spatial warping and larger phase-blend regions preserve traveling wave crests; dispersion timing follows the selected wavelength scale, with subtle continuous drift. The reflection reprojection now smoothly bounds large offsets instead of returning to a flat mirror. This retains ripple breakup in strong slopes without new reflection captures or texture samples. **Video lake · previous** preserves the first version for immediate comparison. Both modes held approximately 60 FPS in the checked Water level / Fjord detail views. Sequential one-second Fjord detail samples: previous 5.17 ms CPU frame submission, refined 5.61 ms, both 17 render calls. These short CPU samples and capped FPS do not establish equal GPU time; native timestamps remain unavailable. All 30 tests and the build pass.

### Subtle 3D crests (Video lake only)

The **3D crests** checkbox enables real vertical vertex displacement and matching interpolated slope normals on the Video lake preset. Three analytic gravity-wave components (5.1–11.3 m wavelengths) sit beneath the existing FFT normal detail; these are not heights recovered from the Phillips FFT. Their summed maximum amplitude is 7.4 cm at 7 knots, capped at 10.36 cm at high wind, and zero at zero wind. Peaks vary with time and world position rather than following the camera.

One adaptive 129² grid (16,641 vertices / 32,768 triangles) replaces the two-triangle flat water mesh when enabled. The central 96 m uses 1 m spacing. Displacement fades smoothly from radius 24 to 48 m before the coarse outer cells, and tapers with the existing coast mask. Geometry mapping follows the camera through uniforms, without per-frame CPU mesh rebuilds. Reflection capture remains planar; this is a small-amplitude approximation without wave self-reflections, breaking, buoyancy or wakes. The original flat mesh returns on unchecking the option or switching modes. The capture culling bounds include the displacement height.

Live Water level, 7 knots, reflections on: displaced and flat both approximately 60 FPS, both 17 render calls / 2 FFT render calls / 6 reflection calls. Initial settled samples: on 5.17 ms CPU frame submission, off 5.18 ms; a subsequent on sample was 5.53 ms. These short samples do not establish equal GPU time; timestamps remain unavailable. The displacement adds vertex arithmetic and one vertex-stage coast-mask lookup, with no new render passes, simulations, or fragment texture samples. No WebGPU errors observed. Existing 30 tests and build pass.

### Crest-aware reflections

**Wave reflections** switches between the previous lookup and the new crest-aware lookup while retaining the same displaced mesh. Available only in Video lake with 3D crests enabled; disabled crests automatically use the previous path. The new path mirrors the displaced surface origin about mean sea level for the initial planar-capture UV, then intersects the reflected ray with the captured hit’s view-depth plane. Sky rays project as directions at infinity, avoiding artificial height parallax in distant clouds. A macro normal from the same crest slopes carries coherent motion while retaining 65% of the fine ripple normal contribution; original Fresnel, roughness/minification and coverage filtering remain. This weighting is an artistic finite-footprint approximation, not exact angular integration.

The depth lookup count, capture sizes, FFT workload and render-pass count remain unchanged. This still cannot recover hidden reflected geometry or wave self-reflections from a single planar depth layer. Large UV excursions remain smoothly bounded to avoid stretching capture edges.

Validation: all 30 existing tests and the build pass; no WebGPU errors or WebGL attempts. After closing the extra evaluation tab to remove competing workload, sequential settled Water level samples at 7 knots measured approximately 60 FPS for both paths (17 frame render calls, including 6 reflection calls and 2 FFT render calls). CPU frame submission: previous 5.09 ms; new 5.22–5.34 ms. These are short live samples, not a controlled GPU benchmark; native GPU timestamps remain unavailable. Earlier samples with two flight tabs running dropped to roughly 48–53 FPS and were excluded from the single-preview comparison.

### Norwegian summer fjord correction (current default for `?water=video`)

The preset is now **Norwegian summer · FFT**, opening at a true camera height of **650 m above sea**. Aircraft altitude remains separately displayed. Previous Water level evaluations used a camera only 2 m above sea while the aircraft HUD said 653 m; this was misleading. Explicit 2 m, 150 m, 650 m and sun-glitter views are available. **Earlier close-up · FFT** preserves the previous close-up sampling and tuning for A/B, with the shared geometric crest amplitude reduction.

Inspected the supplied MSFS clip again near 5:12 and 9:02, an elevated Molde/Varden panorama, an AirPano Møre og Romsdal aerial, and an aerial from BORKS’ 2021 summer gallery. Reference links, observed features and seasonal/location uncertainties are recorded in [`../norwegian-summer-water-review.json`](../norwegian-summer-water-review.json). These support broad blue/deep water, large wind-roughness regions and much less visible small-wave motion from altitude. Shallow turquoise water in a different Norwegian bay is not a reason to recolour the entire deep Molde fjord. Photos do not establish exact wind, date or exposure and are qualitative references.

The new profile uses native metre-scale FFT fields at real-time gravity-wave speed, without the old coordinate warping, wavelength multiplier or synthetic phase drift. FFT slope means and second moments scale together with wind, fixing nonzero laboratory waves in calm conditions. Conservative per-band pixel-footprint filtering removes unresolved moving normal contrast, transferring the lost slope variance into roughness. The 2 m / 8 m representative bands and 2–8 pixel transition approximate spectral visibility; they are not an exact frequency integral. Broader wind patches and earlier glitter-cluster averaging preserve large-scale fjord appearance. Direct field samples reduce sampling work compared with the old stochastic untile blend, with no new simulations, render passes or reflection captures.

Real displaced crests use 5.1 / 7 / 11.3 m wavelengths, periods 1.81 / 2.12 / 2.69 s and phase speeds 2.82 / 3.31 / 4.20 m/s, from linear gravity-wave dispersion at 80 m depth. Their combined peak bound is now 4.5 cm at 7 knots. Amplitudes are plausible conservative estimates, not calibrated from a measured wind/fetch/duration spectrum. The existing sun model is Molde on 15 July at 14:00 CEST; a midsummer fjord has many appearances depending on wind, cloud, current, sediment and viewing direction.

Validation: 32 tests and the build pass; no WebGPU errors or WebGL attempts. Settled presentation FPS: previous at 650 m 59.99; summer at 150 m 60.00 and final 650 m 59.95. These are brief capped live checks, not proof of identical GPU duration. Coastline/bathymetry, missing distant terrain, wakes and single-layer reflection limitations remain. All changes stay in this experiment.

### Estimated shoreline shelves and broader sun response

The Norwegian summer preset now adds a smoothed 2048² single-channel coastal shelf texture, computed once from the existing coastline and neighbouring land relief. Low coasts receive wider shelves and steep shores darken sooner. The field stores an estimated optical depth, not surveyed bathymetry. Below 18 m estimated depth, Beer–Lambert attenuation reveals muted rock/algae and sparse sandy bottom colours; deep-water body colour stays unchanged. Existing 4096² coastline coverage remains. Terrain geometry/imagery and shore-mask resolution still limit coastline detail. The added GPU cost is one filtered texture lookup per water shading evaluation; no new render pass, simulation or per-frame distance search.

The sun reflection redistributes 18% of the same direct-sun response into a wider GGX lobe (roughness .34), retaining the narrower sparkle response and the existing sunlight energy. This extends the softer off-axis response without emissive specks or an additional light. Bright glints remain directional and should not cover every viewing direction. The **Sun glitter · off-axis** view offsets the azimuth by approximately 20 degrees for comparison.

Validation: 34 tests and the build pass; live shoreline, 650 m and on/off-axis sun views rendered without WebGPU errors and settled near 60 FPS. These are short live presentation checks rather than GPU-duration benchmarks. The new coastline is an appearance approximation; accurate turquoise shoals require real seabed/sediment data.

Reflection on/off diagnosis: the checkbox disables the additional planar terrain/cloud capture, not the filtered sky/environment reflection or direct-sun specular. With capture on, pale cloud images can dominate and look pasted over the fjord. The planar image/depth reprojection and mip blur do not integrate angular roughness like the environment BRDF. In the current implementation the captured colour replaces the environment term where valid, rather than supplying a confidence-weighted geometry contribution to a consistent angular lighting model. The off appearance is the better baseline for a future reflection correction; reflection detail should not be improved by increasing image strength.

### Reflection-off foundation with blended scene detail

The Norwegian summer preset now keeps the filtered environment reflection from the off path as its foundation. Turning **Water reflections** on adds bounded scene detail; it no longer replaces that foundation with the planar image. Shallow water/body colour, direct sunlight and the wider sun-glitter lobe are unchanged by this blend. Other water modes retain their prior reflection code.

Terrain and sky/cloud radiance are separated with the existing premultiplied terrain coverage. Terrain corrections are weighted 8–55% before roughness/capture confidence, depending on grazing angle; cloud correction is weighted 4–20% and bounded to 25% of the covered base return, limiting cloud changes to at most 5% of the base. Negative terrain radiance cannot remove more than 55% of the base at the strongest valid grazing response, preserving contrast within dark reflected terrain instead of clipping every dark pixel to one value. Roughness fades capture detail between .18 and .42; screen edges and large reprojection shifts reduce confidence. Invalid/disabled captures recover the off-path foundation.

The same two scene/terrain samples and capture budgets are reused. The old extra high-frequency sky-detail sampling block is removed, with no new render passes or simulation work. This remains a conservative single-depth planar approximation rather than an exact angular reflection convolution.

Validation: 36 tests and build pass; no WebGPU errors or WebGL attempts in live evaluation. Inspected 2 m, 150 m, 650 m and off-axis sun views. Settled live observations were approximately 60 FPS (59.98 at water level; 60.00 off-axis sun); these capped short observations do not establish equal GPU duration. See [`../reflection-blend-review.json`](../reflection-blend-review.json).

### Sun reflection: 19:06 reference and camera-rotation bug

Re-inspected the supplied [MSFS clip starting at exactly 19:06](https://youtu.be/TM8mD6aZIpE?t=1146), including the adjacent moving sequence. The reference shows a broad silver/gold low-sun path with finer glitter, compared with the isolated wrinkled spot in the previous midday comparison. The clip’s sun angle, exposure and wind remain unknown.

The central bug was the forward world-to-view transform in the sun-only gate: the old vector-first TSL transform applied the inverse camera rotation. It rejected the real sun at many view angles. A shared matrix-first `worldDirectionInView` helper now handles the sun gate, wind basis and directional cloud-shadow gate. This fixes the angular disappearance rather than hiding it with higher light strength.

The Norwegian summer preset also offers a Gaussian Cox–Munk-style wind-slope sun BRDF, with Fresnel reflection, approximate Smith masking and finite-pixel/solar-disc regularization. Statistics are based on [Cox–Munk slope distributions](https://www.oceanopticsbook.info/view/surfaces/cox-munk-sea-surface-slope-statistics); this is an open-water approximation for a fjord, not MSFS shader code or a measured Molde calibration. The existing **Previous GGX** option allows a comparison under identical lighting, with the corrected sun-direction gate in both modes.

Open `/molde.html?water=video&sun=low` for **Low sun · reference**, with the sun about 13.12 degrees above the horizon (Molde, 15 July, 20:30 CEST). **Summer · 14:00** retains the original ~48.54-degree midday sun. Changing lighting reloads the scene to regenerate coherent atmospheric/sky/environment captures. Low-sun colour is a conservative warm approximation.

Validation: 38 tests and build pass. Native WebGPU floating-point readback initially returned zero for the incorrect transform; corrected mirror-aligned camera probes at azimuths 0/90/225 degrees gave radiance 7.66505/7.66502/7.66973. `/molde/sun-probe.html` exercises the shared direction helper and solar gate, asserting finite positive radiance and <2% azimuth variation. Main low-sun evaluation had no WebGPU errors and settled at approximately 60 FPS. Interactive moving-view samples varied 40–60 FPS, including the previous GGX model; these are not controlled GPU timings. The revised sun model adds arithmetic but no render passes, FFT work or texture lookups. All code stays in this experiment.

### Fine moving glitter within the broad sun path

**Fine glitter** modulates the wind-slope model’s direct sunlight with two world-anchored, continuously advected facet-occupancy signals, plus small phase offsets from the existing FFT slopes. The cells are approximately 2.2 × .65 m and 1 × 1.7 m, representing visible groups of unresolved facets rather than literal individual capillary waves. Bright groups and darker gaps break up the near/mid-distance white stripe, while the broad wind-dependent reflection envelope remains. The previous GGX option is unaffected.

The two symmetric occupancy signals are normalized to unit expected gain under an independent-noise assumption. Footprint filtering fades the variation between .45 and 2.4 facet cells per pixel back to mean gain one; the distant reflection therefore becomes smoother where its details cannot be resolved. No camera-anchored dither or per-frame random reseeding is used. The effect fades in calm wind, and the **Fine glitter** checkbox restores the smooth path immediately for comparison.

Validation: 40 tests and build pass; no WebGPU errors or WebGL attempts. Live sun-facing and off-axis views inspected. Settled sun-facing samples were 60.02 FPS enabled and 59.99 disabled; final enabled 60.01 FPS. These short display-capped checks do not establish identical GPU duration. The effect adds two procedural noise evaluations and derivatives but no texture lookups, render passes or FFT work. The result is a procedural visual approximation, not an exact MSFS shader reconstruction. See [`../fine-glitter-review.json`](../fine-glitter-review.json).

### Refined individual animated glints (supersedes the patch-based glitter)

The earlier thresholded-noise glitter was too coarse and appeared like a drifting pattern. The current **Fine glitter** implementation replaces it with small jittered Gaussian highlights. Nominal cells are .70 × 1.10 m; the visible highlights occupy only a small fraction of each cell and are integrated with the pixel footprint. A nine-cell neighbourhood avoids clipping glints at cell boundaries. Fixed per-cell seeds give irregular positions and phases without a repeating bright patch mask or frame-random reseeding.

Each glint brightens and fades with an independent smooth pulse, driven by the animation clock and changing FFT slopes. At 7 knots, nominal pulse periods range from about 1.37 to 2.86 seconds, with short bright intervals. This analytic microfacet phase term is an appearance approximation, not a separate physical wave simulation. The broad wind-slope sun envelope, dark-water shading and corrected world-to-view sun transform remain. Unresolved distant details transition back to the mean lobe, and the existing checkbox gives an immediate smooth-path comparison.

The native GPU regression at `/molde/glitter-probe.html` uses a fixed camera and zero wave slopes to isolate the clock binding. Readbacks at t=0 and .7 seconds had mean gains 1.00508 and .96918, RMS change 4.42977, and 52.30% of pixels changed by more than .1. This verifies real shader animation rather than changes caused by camera motion. Procedural pulse normalization is also covered by the unit tests.

Validation: 40 tests and build pass; no WebGPU errors or WebGL attempts. Settled live sun-view FPS was 60.00 with glitter and 59.99 without. These are short display-capped checks, not a GPU-duration benchmark. The shader adds local arithmetic but no render passes, FFT dispatches or texture lookups. See [`../animated-glitter-review.json`](../animated-glitter-review.json).

### Wave-driven reflection (supersedes independent glint pulses)

Fine glitter now evaluates reflected sunlight from the full FFT/3D-crest normal and eight travelling micro-wave slopes. Brightness depends on the sun/view half vector, not a timer attached to an individual point. A highlight follows the correctly oriented wave face; it is not painted onto every crest tip. Micro wavelengths range from .38 to 3.17 m with gravity/capillary dispersion in metres and seconds. Their resolved slope variance uses 95% of the wind-slope budget, leaving a narrow residual distribution. Pixel filtering returns unresolved wave variance to the broad distribution. There are no random flash clocks, extra textures, FFT dispatches or reflection passes. The old drifting cluster multiplier is removed from the sun lobe only.

GPU regression: advancing wave time from 0 to .3 seconds changes the slope-based reflected radiance (RMS 18.525); returning to time 0 reproduces the original exactly (maximum difference 0). Spatial mean radiance changes from 13.3233 to 13.2895, about .25%. The sun-direction regression also passes at azimuths 0, 90 and 225 degrees. The live 150 m view reports about 60 FPS with fine glitter enabled and no WebGPU errors. This is a display-capped sanity check, not a GPU-duration benchmark. All 41 unit tests and the build pass. Fine glitter still toggles the original mean lobe for comparison.

### Sun streak shape verification

`node experiments/webgpu-weather/molde/sun-streak-analysis.mjs` samples the mean linear BRDF independently of terrain, clouds, tone mapping and fine wave realization. At the low 13.12° sun, the flat-water mirror point is 643.56 m away from an observer 150 m above the water. At that distance the half-maximum cross-section is approximately 72.5 m wide, or 6.45° in azimuth. With the 48.54° summer sun, the mirror point is 132.53 m away and its angular width is 33.03°. These are idealized model measurements, not measurements from the reference video.

The low sun therefore gives an elongated path with narrower angular width toward the horizon and smooth lateral falloff. Fresnel reflection brightens the distant grazing-angle portion; exposure/tone mapping can make that portion look like a solid pale band when its wave details are below a pixel. The live sun-facing and off-axis views show the path follows the sun direction, with the distant portion clipped by land and the near edge broken up by waves. The shape remains derived from viewing geometry and slope statistics rather than a fixed-width screen stripe. NOAA's explanation of sun-glitter geometry is the physical reference: https://psl.noaa.gov/outreach/education/science/glitter/ . See `../sun-streak-shape-review.json` for full samples. Remaining limitations: analytic microstructure and Gaussian wind slopes are approximations; the detail filter uses representative wave bands, not a full spectral BRDF integration.

### Local wave packets and distant sun detail (supersedes global analytic carriers)

The sun microstructure now uses nine overlapping, jittered 6 × 14 m packets with two independently seeded carriers per packet. Integer PCG mixing replaces correlated floating-point facet seeds. Each carrier has its own direction, phase and .55–4.5 m wavelength, with gravity/capillary dispersion. Packet envelopes drift at .86 m/s along wind and .07 m/s across it; the carriers travel at their own phase velocities. Compact smooth envelopes make neighbours overlap without hard tile switches or independent flash timers. This is an optical normal-field approximation, not additional displaced waves.

Each carrier is filtered by its projected phase derivatives, with approximate pixel-area convolution and a cutoff before Nyquist. An elongated grazing pixel can retain a ripple across its short dimension, unlike the old maximum-footprint rule. Derivatives use continuous world position, not a changing cell seed: differentiating a seed across a GPU quad introduced seam suppression. Once the entire packet becomes unresolved it fades to the mean BRDF. Full local covariance is normalized into 80% of the wind-slope budget, and the unresolved covariance is retained in the residual Gaussian BRDF. This avoids over-allocating diagonal variance when local directions align. Smooth wind-group variance varies .55–1.45 around a statistical mean of one; it modulates roughness rather than applying a brightness mask.

The solar normal retains the true displaced crest normal from position derivatives. Only 35% of the existing small FFT normal is blended into that normal, so its 16 m repetition is not magnified into the sun pattern. Reflection/body normals and geometry are unchanged. The broad sun geometry and sun strength remain; no white dots, exposure clamp, camera-dependent wave scaling or separate sparkle lights are added. Fine glitter off remains the mean-lobe comparison.

#### Distant footprint verification

`/molde/glitter-probe.html?distant` tests 1.25 × 5 m pixels. Native WebGPU readback at times 0 and .3 s gives mean radiances 14.08941 and 14.09407, RMS change 1.39893, and an exact repeat at time 0. Residual covariance stays positive (minimum determinant / mean determinant .33017); resolved variance remains below the .8 budget. At .125 m square pixels, RMS change is 24.02542, the repeat is exact, and the minimum normalized residual determinant is .04394. The probe's Reinhard proxy is only a contrast diagnostic; the actual flight scene continues using AgX.

The live 150 m view shows shorter irregular wave sections through the middle/near path, with a smoother bright return at the very far end. A perfectly broken distant path would require enlarging waves, retaining subpixel structure or changing exposure; none is done here. Strong grazing radiance and pixel averaging still make the far core bright. This is not an exact reproduction of MSFS or a guarantee of every pixel's appearance. The original mean shape analysis remains a useful flat-water baseline; packets now vary local slope width around that baseline.

#### Performance verification

All 42 tests and the build pass. The live 150 m view settles around 60 FPS with no WebGL attempts; the main scene diagnostics now include `waterVisualTime` and show it advancing while flight physics is paused. The packet shader adds arithmetic (18 carriers in one material) but no texture lookups, render passes or FFT dispatches. This is a short display-capped check, not a GPU-duration benchmark. Native testing caught and corrected a WGSL vector-shift type mismatch in the integer hash before completion. See `../distant-glitter-review.json`.

### Two-dimensional microfacet grain (supersedes sinusoidal wave packets)

The previous packet carriers still made continuous ridges and comb-like interference. They are removed. The current sun detail samples a deterministic 256² Gaussian slope field at three independently rotated metre scales (37.173, 59.417 and 91.733 m). The field contains no sinusoidal carriers or preferred wave directions. Its normals advect continuously at .48–.76 m/s, and the actual displaced crest normal still steers reflection. The FFT normal contribution to the solar detail is reduced to .12 so its short tile does not reintroduce repeated ridges. Body and captured-reflection normals are unchanged.

The half-float RGBA field stores two slopes, their mean squared magnitude, and their cross moment. Mip filtering therefore supplies both the mean orientation and unresolved variance/covariance from the same footprint. The BRDF returns unresolved detail to its residual slope distribution. The solar half-vector, Fresnel, masking, broad wind-slope shape, sun strength and exposure remain in use. There are no per-point flash timers or frame-random seeds. Far highlights become soft grain rather than sharp crawling dots. The field is a visual statistical approximation, not an additional geometric wave simulation or MSFS's implementation.

#### Reference and visual check

Revisited the supplied YouTube segment starting at 19:06; the paused adjacent 19:08 cockpit frame shows fine granular sparkle over a soft bright path, rather than long visible bright wave ridges. The native 150 m test view now has that type of fine grain. Fine glitter off/on preserves the broad path, and the formerly prominent comb-shaped pattern is absent in the inspected view. Differences in camera, exposure, atmosphere and shoreline prevent an exact pixel comparison. The far core remains bright and smoothly averaged.

#### Validation and performance

All 42 tests and the build pass. CPU tests check the field's mean, unit slope variance, covariance, deterministic seeds, and lack of correlated rows/columns/diagonals. The actual GPU BRDF probe also checks animation, fixed-time repeatability, positive residual covariance and the slope budget. At .125 m pixels, 16-pixel radiance correlations are .00340 horizontally and -.00539 vertically; they are near zero instead of indicating a long repeating row. This is a targeted regression check, not a complete perceptual similarity metric. At 1.25 × 5 m pixels, detail attenuates while its mean remains stable.

Native GPU means at times 0/.3 s: 14.91598/14.91231 near and 14.08051/14.08013 distant. RMS changes: 10.07384 and .12089 respectively. Both return exactly to the original frame at time 0. The live scene remains around 60 FPS with no WebGL attempts and no current errors. The field replaces 18 analytic carriers and their packet/hash/covariance work with three filtered texture sample calls and a moment combination. It adds about .67 MiB of half-float texture storage including mips; upload and mip generation occur once. It adds no per-frame render passes or FFT dispatches. These are display-capped FPS checks, not a GPU-duration benchmark. See `../microfacet-grain-review.json`.

### Wave-coupled fine grain (supersedes independent layer advection)

The three fixed texture drift speeds have been removed. Microfacet layers now share material coordinates carried by the existing wave state. The sun's crest normal comes directly from the existing smooth `crestSlope` vertex varying used in displacement; the port asserts that this binding is present. FFT water normals contribute .4 of the additional tilt. That combined normal steers the sun/view reflection test and supplies a bounded orbital texture offset. The broad mean sun lobe, exposure, wind-slope statistics, field texture, filtering and three sample calls remain.

The offset is slope × .8 m, softly bounded to 8 cm. This is an effective-band approximation to horizontal wave orbital displacement (slope divided by wave number), not a reconstruction of horizontal FFT displacements. All three grain layers receive the same surface offset; none has an independent animation timer or translation speed. Highlights brighten as the local wave face turns into the sun/camera reflection angle. A bright glint can lie on a reflecting face rather than precisely at a height maximum. Unresolved detail continues to average into the broad path.

#### Wave-following verification

The native GPU probe uses the same three geometric crest bands and dispersion parameters as the test water, plus the production `coupledSunNormal`, `waveFacetOffset` and microfacet sampler. Advancing the wave state from 0 to .3 seconds changes radiance (near RMS 2.31186). Re-rendering the frozen .3 s wave state changes no pixels, and returning to time 0 exactly reproduces the original. Over 2 × 2 m surface patches, the normalized agreement of brightness changes with the smooth wave-face reflection prediction is .8670. This is a directional agreement metric for the near fixture, not a perceptual similarity score or a requirement that every point brighten together. The probe is an analytic crest fixture, not a full FFT scene benchmark.

Near mean radiance is 14.72376 / 14.74105 at times 0/.3 s. At distant 1.25 × 5 m footprints, means are 13.97951 / 13.97947 and RMS change is .46832, with exact frozen/replay matches. The distant 16-pixel block is 20 × 80 m and contains many full wave cycles; the near patch-agreement threshold is intentionally not applied to those block averages. Residual covariance and the .8 slope budget pass at both footprints. The camera-azimuth regression passes at 0°, 90° and 225°. Fine texture stays nonperiodic; the analytic probe still contains the actual physical crest-band repetition.

#### Live view and performance

Inspected the sun-facing view at 150 m and after zooming to about 23 m. The finer grain and broad path remain without reintroducing the earlier comb-like carrier pattern. Settled FPS was 59.99 at 150 m and 59.95 near the surface, with no WebGL attempts or current errors. These are short display-capped checks, not GPU-duration measurements. The change reuses the existing crest varying and FFT normals and adds no texture sample calls, frame render passes, FFT dispatches or CPU wave work. All 42 unit tests and the build pass. See `../wave-coupled-grain-review.json`.

### Exact 19:06 reference refinement

The YouTube reference was paused and stepped with the player controls to **1146.008299 s**, then advanced 18 frames to **1146.308298 s**. The water shows small silver flecks over a soft bright path; camera movement contributes substantially to apparent glint motion. The test scene's close view still had larger, harsher flecks. This comparison is qualitative: the reference does not supply the camera calibration, exposure or measured wind state needed to fit physical parameters uniquely.

The microfacet material correlation scale is now .72 of its previous size (base texel scales approximately .105/.167/.258 m). Grain deviations are mixed at .82 strength around the same mean sun response, softening both bright spikes and dark holes rather than changing sun intensity or exposure. The wave-driven orbital displacement is scaled by the same .72 factor: effective inverse wave number .576 m, soft bound .0576 m. This keeps its displacement relative to the finer material features consistent. Crest/FFT phase evolution, gravity dispersion, crest geometry, FFT tilt mixture (.4), Fresnel and the broad mean sun path are unchanged. No independent motion timers are introduced.

#### Size, movement and brightness check

The native probe's `?earlier` variant reconstructs the previous sampler coordinates by scaling only the lookup-world coordinates along with the new domain/orbital scale, and uses full prior detail contrast. Actual wave position, normals, timing and reflection geometry are identical. It reproduces the prior near-fixture mean and motion RMS, allowing a controlled comparison with the tuned field. This is an earlier-versus-tuned shader comparison, not a numerical measurement of the YouTube water.

Near relative radiance contrast drops from .56893 to .38626 (about 32.1%) while mean radiance changes from 14.72378 to 14.66080 (about -.43%). The fixture's Reinhard diagnostic 5th/95th-percentile values change from .70448/.96746 to .85430/.96091, reducing dark punctuation and extreme bright spikes. The actual flight view still uses AgX. The near wave-face brightness-change agreement rises from .8670 to .9525; frozen-wave and replay differences remain exactly zero. Wave periods are not retimed to copy camera motion in the video. Near radiance motion RMS is 1.53911; distant RMS is .45825 with stable mean 13.97807/13.97809. Residual covariance and the slope budget pass at both footprints.

#### Performance and scene check

Inspected the 150 m and approximately 23 m sun-facing views. The grain is finer and softer, the broad path remains bright, and the prior comb-like ridges remain absent in the inspected views. Both views settle around 60 FPS with zero WebGL attempts and no current error. The change uses the same field texture and three sample calls, with no additional frame passes, FFT dispatches, allocations or animation clocks. Display-capped FPS checks do not establish a precise GPU-time change. All 42 tests and the build pass. All implementation and diagnostics stay within this experiment. See `../reference-glitter-review.json`.


## Spectrum-driven solar calibration (December 2026)

This supersedes the earlier synthetic facet/grain field. `sun-facets.js` now samples the actual 16/60 m FFT slopes and their unresolved diagonal second moments. A small 64² FFT adds a 0.75 m short gravity/capillary band with gravity plus surface-tension dispersion. Both bands use physical metres/seconds; no independently animated glitter texture remains. FFT height-gradient signs and wind bases match the water normals. The short band affects solar optics; it does not add geometry.

`sun-glitter.js` partitions one wind-dependent slope-variance budget between geometric crests, resolved FFT bands and the unresolved Gaussian BRDF. Pixel footprint and a fixed 1/60 s optical exposure return filtered slope energy to the unresolved term. Gaussian Smith masking replaces the former mixed Gaussian/GGX model. The broad wind-dependent sun path remains; subpixel glitter merges into its mean rather than retaining artificial flight-altitude speckles. Diagonal covariance, the Phillips-style short-wave spectrum and the fixed exposure remain approximations.

`solar-calibration.js` samples direct irradiance from the same atmosphere LUT used for the sky. One scene scale, anchored to the existing clear-midday sunlight luminance, drives sky/cloud radiance, directional sunlight and the visible solar disc. The disc uses a physical angular radius and irradiance/solid-angle normalization. Reflection cubemaps and PMREM contain sky without the added disc or fake halo, so the direct water BRDF accounts for the solar disc once. Atmospheric forward scattering remains in sky lighting. This is consistent scene-referred calibration, not absolute measured lux or a camera EV calibration.

The extra short-wave update costs two 64² compute dispatches, two 64² raster passes and mip generation. A warmed 60-update batch completed at 0.375 ms/update on the local browser/device, including CPU submission and GPU queue completion; this is not isolated GPU timing or a universal frame-rate guarantee. No per-frame CPU readback is used. The scene reached about 60 FPS in the low-sun check and about 46 FPS in the summer sun-path check; reload/compilation frames were lower. Full-scene before/after GPU timing was not measured.

Validation: 44 automated tests and production build pass. `/molde/glitter-probe.html` verifies actual native FFT motion, deterministic freeze/replay, finite slope moments and measured energy. `/molde/sun-probe.html` verifies native radiance under camera-azimuth changes. Both GPU probes pass. Main summer/low-sun scenes render with zero WebGL contexts and no shader errors. The Fine glitter checkbox compares resolved detail against the broad distribution.

All implementation changes are confined to this experiment. The experimental Vite transform changes the long-wave output alpha to XX−YY metadata; RGB slope/trace values remain unchanged. Production water sources and the WebGL renderer are untouched by this work.


### Daylight appearance correction

The unified sky/cloud scale above made the established sky approximately eight times darker and incorrectly rescaled the hand-matched horizon palette. This visual regression is corrected: camera and reflected sky/clouds retain the prior radiance scale of 10, horizon colours are preserved directly, PMREM environment intensity returns to .36 and water environment intensity to 1.25. Direct sunlight and the camera solar disc retain LUT-derived irradiance; reflection environments still exclude the added solar disc. This deliberately preserves the prior visual calibration rather than claiming a single photometric scale across the artistic horizon, atmosphere and materials. Wave-driven glitter and its shared slope-energy budget remain unchanged. Summer horizon and aerial water were visually checked at 2 m and 650 m, with no shader errors and 60 FPS observed.


### WebGL lighting and horizon comparison

The comparison page now supports synchronized summer/low-sun lighting and a clear-sky toggle, with 640×480 output samples after 32 settled frames. The active WebGL sky is `installScatteringSky` in `flight-atmosphere.js`, which replaces the fallback gradient during weather startup. The test scene keeps the native atmospheric sky and now matches that active sky's height-dependent 95 km visibility haze, actual directional horizon palette and camera solar disc/halo. Reflection environments continue to exclude the added disc/halo to avoid counting the solar reflection twice.

Direct sun colour/intensity, ambient/hemisphere/fill colours and intensity, fill direction, fog colour, environment gain and exposure now follow the same time-of-day response as WebGL. This supersedes the earlier LUT-derived direct-light colour: measured LUT irradiance remains diagnostic metadata, and applied lighting is explicitly identified as the WebGL reference. A restrained sky-only daylight gain of 9.4 (versus 10 for low sun/cloud output) reduces the native LUT brightness offset without rescaling the horizon palette. It fades smoothly with sun height.

In the final clear summer north view at 700 m, upper/middle/horizon mean RGB differences are at most 2.70/1.15/1.07 levels out of 255. Before the gain adjustment they were 5.54/3.77/1.00 levels. At low sun, south/west sampled band differences remain below 1.67 levels; the daylight gain does not affect those low-sun samples. The 2800 m clear-sky view was also checked before the final daylight gain. These are band averages, not per-pixel equality or a general cloud-placement accuracy measure. Small differences between atmospheric implementations remain.

The full flight scene was visually checked at 2 m and 150 m. The final 150 m sun-path view reports approximately 60 FPS, no shader errors and zero WebGL contexts. The FFT wave/glitter implementation is unchanged; these corrections add no render passes, simulation dispatches or per-frame readbacks. Output sampling exists only in the comparison fixture after settling, never in the flight scene. All 45 automated tests pass, including captured midday/low-sun lighting regressions. All implementation changes remain under this experiment.


### Bright fjord look from the video at 19:10

Inspected the linked MSFS 2024 video at playback time 1150.002883 s in the browser. The view has a bright warm reflection toward the sun, cool blue water away from it, luminous haze between mountain silhouettes and a shaded cockpit. This is a visual reference; the recording does not establish physical light intensities or the proprietary simulator's shader settings.

The `Sky look` selector now offers `Bright fjord · video` and the unchanged `WebGL match`. The bright look is the default for `?water=video`, with `?look=webgl` overriding it. The isolated weather comparison continues to default to the WebGL match. Switching looks reloads the experimental scene and retains the lighting/time query.

The bright look increases direct sunlight by 45%, atmospheric sky/cloud output by 18%, hemisphere/fill lighting by 20% and environment gain by 10%. The horizon/fog/cloud-horizon endpoint shifts toward pale blue, with a lighter warm endpoint toward the low sun. The camera solar disc uses scene radiance 128 instead of 32 at the same angular radius; existing glare supplies the soft glow. Exposure remains unchanged, so the complete image is not globally lifted. Reflection environments still exclude the added solar disc/halo. Wave spectra, slope-variance budget, wave-driven sparkle and broad sun-path shape are unchanged; their brightness follows the single stronger direct sun.

All changes remain in this experiment. No new render passes, texture samples, FFT updates or per-frame CPU readbacks are introduced. The active bright look was visually checked at water level and with low-sun lighting. The warmed preview reports approximately 60 FPS, zero WebGL attempts and no current shader errors. All 45 existing tests pass, including unchanged WebGL lighting-reference regressions.


### Refined bright-fjord comparison at 19:10

Revisited the reference at 1150.007173 s. The key visual separation is a creamy-white solar reflection surrounded by cool blue water/haze, with warm atmospheric glow toward the sun. The video location, terrain silhouettes, camera and exposure are not identical to Molde; this is a qualitative lighting match, not a pixel match or measured photometric calibration.

The bright look now uses direct-sun gain 1.55 (previously 1.45), hemisphere/fill gain 1.26 (previously 1.20) and environment gain 1.06 (previously 1.10). Sun colour is slightly whiter/creamier, hemisphere fill retains more blue, and the horizon/fog/cloud endpoint shifts toward pale blue `#7eb8ef`. The sunward horizon endpoint is a lighter cream. Exposure and camera solar-disc size/radiance remain unchanged from the first bright look.

A smooth, altitude-fading cool-haze join blends up to 28% of the blue horizon endpoint near the skyline, outside the sun's warm region. Its angular taper runs from dot(ray,sun) .92 to .995, preserving the native bright solar aureole while avoiding a grey band across the entire view. The join fades with absolute elevation, so it does not repaint the lower hemisphere. The same sky is used for sun-free environment/reflection captures.

FFT wave spectra, wave-driven glitter, variance budget and sun-path geometry are unchanged. No new render passes, texture samples, FFT dispatches or readbacks were introduced; only uniform colours/gains and scalar sky arithmetic changed. All 45 tests and the production build pass. Native rendering reports zero WebGL attempts and no current shader errors. In this browser session, the existing scene was around 42–47 FPS before adjustment and the refined off-axis view around 45–46 FPS; these are display readings under current desktop load, not isolated GPU timings. The previous 60 FPS observation should not be treated as a guarantee for every session.

The WebGL-match look remains unchanged and selectable. All changes stay under this experiment.


### Restoring the fjord frame budget without visual downgrades

`reflection-cache.js` reuses the existing full-resolution terrain/cloud reflection when the capture camera/projection and scene revision are unchanged. Imagery completion, water mode, cloud/shadow updates, controls, camera changes and active flight refresh captures. Moving crests and FFT glitter continue to run each frame; they alter reflection lookups, not the static scenery being captured.

`stationary-clouds.js` retains two complete 16-phase temporal cycles before reusing an unchanged cloud view. Camera/projection, viewport, history reset, cloud cover/resolution/reconstruction mode and nonzero cloud advection invalidate reuse. Moving cameras keep full-rate cloud rendering. Reflection captures refresh throughout initial cloud/shadow settling. No resolution, ray-step count, shadow resolution, reflection strength, lighting, wave geometry or glitter parameter was reduced.

Opt-in profiling (`waterProfile`) uses a short BroadcastChannel lease to suspend other Molde flight previews while timing one scene, then resumes them on close/expiry. This avoids accidentally benchmarking two full simulators concurrently. The existing timestamp queries return zero on this browser, so the report uses displayed FPS and CPU submission clocks, not isolated GPU timings. Diagnostic bypasses `reflectionUncached` and `continuousClouds` reproduce the original per-frame work.

Isolated matched low-sun / bright-fjord / 7 kt / 32% cloud / 150 m sun-facing checks: uncached 47.43 FPS, 19.97 ms CPU submission/frame, 10.64 ms reflection submission and 19 raster render calls/frame; optimized 60.00 FPS, 3.92 ms CPU submission/frame, .008 ms reflection submission and 12 raster calls/frame. FFT still makes four raster calls plus its native compute dispatches, with unchanged animation. The optimized sun-facing and off-axis views, weather-change recovery and fixed-camera active-flight view reached 60 FPS. Main summer fjord-650 view resumed at 59.94 FPS after closing the benchmark. Brighter solar reflection, blue horizon and visible fine wave motion were checked; zero WebGL attempts/current shader errors.

The fully moving aircraft chase view remains approximately 39–44 FPS in this session and still uses the original full-rate rendering path. These changes restore the inspected fjord views to 60 FPS; they do not establish a universal 60 FPS guarantee during camera movement or in every aircraft view. The chase cost is dominated by aircraft/compositing rather than FFT updates.

All 47 tests and build pass. Added tests cover reflection invalidation and cloud convergence/restart for camera, weather, viewport and advection changes. All changes stay inside this experiment.

# Fjord water restart — proposed architecture

## Status

V2 retired from gameplay routing, including old water=v2 URLs. Legacy is the
temporary renderer. V2 source retained inactive, not deleted, for reference.
No replacement implemented yet. Keep shoreline masks and approved imagery blend.

## Target and acceptance

Target aerial Norwegian fjord scenery, not a generic stormy ocean. Author separate
sheltered and exposed presets; do not assume one dark-blue colour or wind strength
fits every fjord/weather condition. Use matched real photographic references
before tuning. Cloud configuration stays frozen.

Record fixed camera position, view direction, time, weather, exposure, viewport,
render scale, random seed and simulation time. Include overhead, 3000ft oblique,
grazing horizon and low shoreline views; calm/moderate wind and clear/overcast.
Save independent source checkpoints before each accepted iteration.

Performance target, not measured promise: aim for <=2ms incremental GPU cost at
the user's normal resolution; provisional upper budget 3ms. Measure full water
cost: simulation, captures, filtering and surface draw, plus total frame median
and p95. Compare against water-disabled and legacy runs. Never infer performance
from build success. Existing timers cover capture only and need expansion.

## Surface representation

Start with two periodic GPU slope fields at distinct world scales. Prototype
256x256 fields from directional wave spectra, computed offscreen once per update
rather than many trigonometric waves per visible fragment. A spectral FFT is a
candidate, not a prerequisite: first compare it against a cheaper analytic field.
Avoid identical periods, directions and speeds that reveal tiling.

Store slope first and second moments in mip levels. Use mean slopes for resolved
normals and covariance (second moment minus squared mean) for unresolved roughness.
Check normalization, energy and anisotropy numerically. Do not use ordinary
averaged normal mips as if they preserve slope variance. One distribution drives
sun, sky and reflection filtering. No separate artistic roughness for clouds.

World-anchored broad wind/fetch/shelter fields modulate spectral energy smoothly.
Start with an authored low-resolution mask; coastline-distance alone is not a
wind-shelter model. Small waves disappear into statistical shading, not flat glass.
Geometry displacement is optional close to water; aerial water can stay planar.

## Lighting and reflections

Use dielectric Fresnel (water IOR about 1.333), energy-consistent reflection and
transmission, HDR sky radiance and the actual sun direction/weather attenuation.
Prefilter sun/sky using the same slope covariance. Exposure/tone mapping once.

Terrain is finite-distance geometry; clouds/sky need consistent spatial treatment.
Do not sample reflected terrain as if it were an infinitely distant sky direction.
Begin with an undistorted planar capture to validate projection, oblique clipping,
depth, shore alignment and reflected sky. Then introduce bounded depth-aware
perturbation, rejecting invalid samples and using a defined environment fallback.
Preserve silhouettes during filtering; do not smear land across water to hide errors.

Start with a 512px reflection target. Update on camera/weather change; any reduced
update cadence must have reprojection or an explicit motion threshold to prevent
lag. Reflected cloud history must be isolated from the main camera's history.
Only add 1024px or more frequent cloud capture if measurements justify it.
SSR/ray tracing is outside the first prototype, not required to test the core model.

## Colour and shore

Depth-dependent absorption/scattering, not a uniform cyan overlay. Dark water when
looking down, stronger reflected sky at grazing angles; no blanket reflection gain.
Retain existing nearshore imagery as an explicitly artistic fallback. Shoreline
distance is not bathymetry: do not invent a wide shallow shelf beside steep shores.
Avoid treating baked sky/sun in satellite water pixels as underwater ground truth.
Restrict foam to justified wakes, breaking waves and exposed shore areas.

## Build order and stop gates

1. Fixed-view visual comparison and whole-water GPU timer; snapshot legacy.
2. Slope fields and variance mip filtering; neutral sky and single sun.
3. Weather-aware sky lighting; validate calm versus rough response at altitude.
4. Geometrically correct planar terrain/cloud reflection, then rough filtering.
5. Wind shelter variation, absorption and approved shoreline blend.
6. Actual-scene performance and motion tests. Promote only with user approval.

If step 2 still looks smooth at altitude or tiles visibly, stop there rather than
compensating with reflection brightness/blur. If step 4 fails projection tests,
fix capture math instead of changing wave parameters.

## Primary references

- Bruneton, Neyret and Holzschuch, Real-time Realistic Ocean Lighting:
  https://morpho.inrialpes.fr/Publications/2010/BNH10/article.pdf
  Research basis for transition from waves to statistical slope shading.
- NVIDIA GPU Gems, Effective Water Simulation from Physical Models:
  https://developer.nvidia.com/gpugems/gpugems/part-i-natural-effects/chapter-1-effective-water-simulation-physical-models
  Practical geometry/texture wave separation.
- Crest system notes: https://docs.crest.waveharmonic.com/Manual/Guides/SystemNotes.html
  Multi-resolution data architecture; reference, not a drop-in Three.js package.
- Ubisoft, The Challenges of Rendering an Open World in Far Cry 5:
  https://advances.realtimerendering.com/s2018/The%20Challenges%20of%20Rendering%20an%20Open%20World%20in%20Far%20Cry%205%20%28With%20Notes%29.pdf

This proposal does not claim to reproduce Microsoft Flight Simulator internals.
Check code/asset licences separately before reusing any reference implementation.

## First experimental milestone — 2026-09-22

Opt in through `?location=molde&aircraft=ls8&plan=1&water=lab&waterprofile=1`.
Legacy remains the default; no cloud/scenery changes. V2 is not selected by gameplay.

Implemented two 256-square half-float periodic slope/moment maps, generated on
the GPU and mipmapped. Unresolved slope variance feeds physical roughness,
while resolved slope drives the surface normal. Wind direction and broad wind
patches modulate the same field. Physical sun and the existing sky environment
light the surface. Existing shoreline blending remains in place.

This is a limited analytic wave field, not FFT simulation or a fully anisotropic
BRDF. Planar terrain/cloud reflection captures deliberately do not run in this
mode yet. No claim of exact visible-cloud reflection alignment is made.

Browser check: no shader errors; visible surface and sun highlights confirmed
after camera orbit. Broad wind regions are visible, but the wave field still
shows directional regularity and distant water is too uniform. Not a finished
photorealistic result. A sample of the asynchronous water GPU timer read 3.17 ms
at render scale 1.50; this includes wave generation/mips and surface draw, not
the whole frame. It is not a controlled benchmark or a performance improvement
claim. The provisional budget has not passed.

Next gates: reduce wave repetition with a broader physically scaled spectrum,
collect repeatable fixed-view timings, then add independently verified finite
terrain reflections. Do not conceal reflection errors by flattening the wind
field. Keep the experiment opt-in until both visual and timing gates pass.

## Wave and wind refinement — 2026-09-22

Replaced the 20 regularly enumerated modes with 32 unique seeded integer wave
vectors per domain, with independent phases and normalized slope energy. Domains
are now 37/137 m, with nominal wavelength bands 1.1–9/4–24 m. Spectrum generation
is CPU setup only; the GPU does not recompute random directions each texel.
Wind patches use elongated, domain-warped noise plus filtered smaller variation.
Both resolved slopes and unresolved/capillary roughness follow that local wind.

21 targeted tests and production build pass. Browser shader logs showed no errors.
Orbit inspection showed finer highlights and clearer rough/calm regions, without
the earlier long regular crests. Distant contrast is still restrained, and this
does not add planar terrain or exact cloud reflections. One observed water GPU
reading was 3.40 ms at render scale 1.50 (73 timer samples); not a matched benchmark
or proof of a speed gain. Clouds, shoreline blend and legacy defaults unchanged.

## Mean-plane reflection integration — 2026-09-22

Lab mode now captures mirrored terrain plus full scene-linear cloud radiance at
the existing 512-pixel gameplay resolution. It replaces environment specular
radiance inside Three's physical lighting, rather than adding a second Fresnel
layer over the final water colour. Direct sun glitter, wave energy, wind patches,
shoreline blending and default/legacy mode remain unchanged.

The initial projection is deliberately undistorted: mean-plane geometry remains
aligned, without guessed normal-to-UV offsets for finite mountains. Bounded mip
filtering follows material roughness and screen footprint; out-of-capture edges
blend to the sky environment. This is not yet a full rough-surface ray solution.
Cloud silhouettes remain too mirror-like in the inspected views, and distant
coast filtering/coverage still needs scrutiny. Do not call this photorealism or
claim that roughness filtering is physically complete.

Single-tab observations: pre-capture baseline 5.70 ms / 60 FPS at the start;
after capture 5.02 ms / 59 FPS in an orbited view, render scale 1.50. These are
different views with changing scene/weather state, not a controlled speed
comparison. Timer covers wave generation, capture/composite and surface draw.
No browser shader errors; 21 targeted tests and production build pass.

## Repeating crest correction — 2026-09-22

The previous triangular phase blending removed exact short tile repeats but did
not solve the straight-carrier/woven highlight appearance. Lab waves now have
shorter wavelength bands, periodic phase bending and packet envelopes in the
offscreen moment generator. Near-Nyquist resolved slopes are transferred into
variance before becoming visible aerial patterns; second moments are retained.
Reflection projection, cloud intensity, shoreline settings and wind patches are
unchanged. This is a procedural approximation, not a measured fjord spectrum.
Initial visual check still showed fine structure at the highlight, prompting
more conservative pixel-footprint thresholds. Build and 13 focused tests passed;
no shader errors on the first browser check. Full photorealism is not established.

## Aerial woven-pattern correction

Filtering resolved normals alone was insufficient: squared crests remained in
the local second moment and therefore modulated roughness/highlights. Unresolved
moments now converge to the coarsest mip's spatial mean. Additionally, these
small explicit ripples fade between 80 and 350 metres viewing distance; beyond
that, wind-modulated statistical roughness represents them. This is an intentional
aerial LOD approximation, not a new ocean simulation. Wind patches and reflection
strength/projection are unchanged. Close-up wave quality remains a separate test.

## Dense spectral replacement — 2026-09-22

Replaced the 32-carrier generator with two 128x128 frequency grids at 64/239 m.
Seeded Gaussian complex amplitudes use a fetch-limited Phillips-style spectrum,
deep-water dispersion and conjugate pairing. GPU inverse FFT computes both
slope components; spatial moments/mips drive filtering. This is a dense spectral
surface-normal simulation, not displaced water geometry, breaking waves, wakes,
or bathymetric refraction. It is not a copy of MSFS's proprietary renderer.

Removed the 350 m flat-normal cutoff. Pixel footprint controls resolved detail.
Wind patches, mask/transparency and legacy/default rendering remain unchanged.
Planar sky sampling now follows the same reflected slope direction; finite terrain
uses one depth-anchored reprojection with disocclusion rejection. That remains an
approximation, not full ray tracing; distant capture/filter artifacts remain.

Both cascades initialize together, then alternate per frame (30 Hz each at 60 FPS).
Initial unstaggered observation: 17.62 ms water / 42 FPS. Staggered observation:
11.68 ms / 46.3 FPS, render scale 1.50. These are live view samples, not controlled
benchmarks. Above the provisional budget: retain opt-in `water=lab` only.
Browser checks showed irregular surface highlights and fragmented cloud reflections
at flying altitude, no shader errors. Distant water still too mirror-like/banded.

Validation includes inverse-FFT stage schedule against direct inverse DFT, seeded
spectrum energy/conjugate-pair checks, update/dispose/target-restoration tests and
shader integration tests. No automated GPU numerical readback comparison yet.
Technical reference consulted: NVIDIA GPU Gems, Chapter 1, Effective Water
Simulation from Physical Models (linked above); implementation here is original.

### Aerial-reference scale and reflection balance — 2026-09-22

Compared Visit Norway's elevated Molde/Varden photograph and AirPano's aerial
Møre og Romsdal photograph (via Austria-Forum). These show much less resolved
crest structure and subtler reflected detail than our current partly-cloudy
scene; they are visual references, not weather/exposure-matched measurements.
FFT domains are now 16/60 m, with spectral knee wavelengths 3/12 m, retaining
normalized slope energy. Pixel filtering thresholds follow the smaller scale.
Added short-chop roughness and wind/angle-dependent blending of planar detail
toward the filtered sky probe. This is an explicit approximation to angular
filtering, not an exact energy-conserving convolution. Direct sun BRDF, wind
patch layout, shoreline transparency, clouds and default water are unchanged.
23 targeted tests and production build pass. First browser check had no shader
errors, smaller ripples, but still excessive cloud contrast; reduced planar
coherence further. Distant reflection banding remains a separate limitation.

### Standard-colour hybrid — 2026-09-22

On user request, lab now retains the standard material body colour (0x17292e
in gameplay) and applies the standard wind-dependent body return and reflection
grade. The latest small FFT waves, moment filtering and lab reflection capture
remain. Direct sun and shoreline hooks are preserved. Default water is unchanged.
Targeted suite: 23 tests pass; production build passes.

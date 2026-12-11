# Realistic water — incremental implementation

## Architecture audit (2026-09-22)

- Installed Three.js: 0.185.1; WebGLRenderer on WebGL2. No active WebGPU backend.
- Existing JavaScript application with GLSL ShaderMaterial/onBeforeCompile hooks,
  postprocessing EffectComposer, Takram clouds/atmosphere and PMREM sky lighting.
- Gameplay water uses createShowcaseFjord with vector sea/lake geometry, a 512px
  planar reflection and a shoreline imagery blend. Standard is preserved.
- Terrain: streamed imagery/elevation tiles, local detailed terrain where available,
  coast polygons and separate land/water surfaces. Local coordinates use metres;
  longitude scaled by 111320*cos(latitude), north/south by 111320.
- Perspective camera: near 1 m, far 80000 m. FogExp2 with visibility-driven density.
- Sun: DirectionalLight plus procedural sky; hemisphere/ambient and a separate
  directional sky fill. The latter can create a second direct specular highlight.
- Weather: wind speed in knots, wind-from heading in degrees, cloud layers/cover,
  visibility and time of day. No automatic bathymetry/fetch/shelter map exists.

## Smallest clean change / completed Phase 1

Scenery > Water realism offers Standard (default) and Realistic (PBR preview).
The choice also appears in the in-flight weather/scenery settings and is saved
with weather preferences/flight plans. Old water=lab/v2 URLs remain retired.

New strict TypeScript modules:

- WaterSystem: mode lifecycle and weather bridge; no replacement mesh or duplicate
  scene, so coast masks and shoreline hooks remain attached.
- WaterEnvironment: typed wind/environment/optical interfaces and bounded wind
  response. Fetch/shelter/depth are currently explicit approximate constants,
  NOT measured or derived from the local terrain. Wind speed eases over 3 seconds.
- WaterMaterial: dielectric Fresnel at IOR 1.333, Beer-Lambert attenuation with
  approximate absorption/scattering coefficients, analytic multiscale GPU micro
  slopes with pixel filtering, retained Three GGX sun specular, planar/environment
  fallback, existing atmospheric fog. Realistic excludes sky-fill direct specular
  while keeping its diffuse illumination. Standard lighting is unchanged.

No new texture allocation, wave render passes or CPU/GPU readback in Phase 1.
It reuses the existing 512px capture; it still renders every water frame, so
reflection scheduling is NOT solved yet. 60 FPS is a target, not a verified claim.

The current capture preserves Standard's cloud-compositing treatment. Fully
physical cloud radiance, angular reflection filtering and sun/probe double-count
audits belong to Phase 5. Micro detail is not FFT; no displacement, Jacobian foam,
SSR, terrain-derived sheltering or WebGPU support is claimed in this preview.
This is a working foundation, NOT the requested final production-grade ocean.

## Next phases / acceptance gates

2. GPU JONSWAP single-cascade IFFT: verify energy, dispersion, conjugate symmetry,
   height/slope outputs and GPU timings before enabling it in Realistic.
3. Configurable cascades with non-overlapping spectral windows. Suppress offshore
   swell inside fjords; stagger slow cascades and ease spectrum transitions.
4. Camera-relative clipmap/radial grid retaining geographic land masks. Verify
   shoreline depth stability, long-flight precision, cracks and 20–50 km horizon.
5. Bounded/scheduled reflection capture, correct terrain reprojection, angular
   filtering, sky fallback, sun-only GGX glitter and restrained Jacobian foam.
6. Coastline-ray fetch and terrain shelter preprocessing. Flag estimated depth;
   never interpret imagery colour as measured bathymetry.
7. Smooth weather/preset transitions: Calm Fjord, Light Fjord Breeze, Windy Fjord,
   Exposed Coast, Open Norwegian Sea, Mountain Lake, Storm.
8. Profile matched camera/weather routes on desktop/lower-end hardware. Adaptive
   resolution/update rate and no Standard regressions are release gates.

## WebGPU decision

Keep the present WebGL2 backend for Phase 1. A direct WebGPURenderer swap is not
compatible with existing GLSL/onBeforeCompile materials and compositor. Before
Phase 2 choose either a GPU texture-pass FFT on this practical WebGL2 fallback,
or a separately tested TSL renderer migration including Takram/postprocessing.
Do not copy WebGPU results through CPU/WASM each frame to the WebGL renderer.

## References

- https://threejs.org/manual/pages/webgpurenderer — migration constraints.
- https://threejs.org/docs/pages/WebGLRenderer.html — current backend.
- https://jtessen.people.clemson.edu/reports/papers_files/coursenotes2004.pdf —
  Tessendorf spectral-water reference for Phase 2; no borrowed source code.

## Validation

`npm run typecheck:water`, `npm run test:water`, `npm run build`.
Regression tests compare Standard shader text and colour before/after switching,
check shoreline-hook composition, and verify wind bounds/smoothing.
All 16 targeted tests, strict TypeScript checking and production build pass.
Browser-verified Scenery category, in-flight selection and round-trip renderer
telemetry; no shader errors in the Realistic view. The preview is visibly smooth
at altitude (as expected without resolved FFT displacement); it is not a completed
visual-quality or performance acceptance test.

## Phase 2 implemented — single GPU wave cascade

Realistic now runs a 128² JONSWAP spectrum and inverse FFT entirely through
WebGL2 GPU texture passes. This keeps the current renderer/compositor intact.
The 64 m domain resolves a bounded 1.5–20 m wavelength range; there is no added
offshore swell. Wind, approximate fetch and shelter control spectral energy.
Standard's material and wave appearance remain unchanged.

The output contains metre-scale height, two slopes and a slope second moment.
Mip filtering transfers unresolved slope variance into roughness. Existing
filtered micro-ripples remain separate. Height is generated but NOT applied to
the mesh yet: geographic shoreline geometry stays unchanged until Phase 4.
Colours and reflection treatment remain the Phase 1 implementation.

The simulation has 16 GPU passes per update, capped at 30 updates/second, with
three half-float targets (approximately 427 KiB including output mipmaps).
No runtime CPU FFT, wave upload or readback is used. Switching to Standard
disposes the simulation. Unsupported float render targets fall back to the
Realistic micro-ripple shading. These are cost bounds, not a measured GPU-time
or framerate guarantee. Single-domain repetition and update interpolation
remain limitations; multiple cascades are the next step.

Validation: 20 targeted tests, strict TypeScript and production build pass.
The development-only `/water/validate.html` runs a GPU known-cosine test:
maximum height error 0.000904 m; slope error 0.000257. The JONSWAP test at 5 m/s
wind, 6 km fetch and 0.65 energy yields 0.0393 m RMS height, near-zero mean,
finite slopes, temporal evolution and zero waves at zero wind. Render-target
restoration also passes. The live Molde view reports the 128² cascade active
with no shader errors. Numerical correctness is not final visual acceptance;
matched-route GPU timing and broader viewing-angle checks remain necessary.

### Phase 2 visual correction

Realistic-only: domain-warped, world-anchored wind lanes and smaller catspaws
now modulate both FFT slope energy and unresolved roughness. Reflection mip
filtering responds more visibly to this variance at altitude. A bounded aerial
coherence correction (up to 38% in rough, downward-viewed areas) compensates
for the single planar sample; this is explicitly an approximation, not a full
angular BRDF convolution. Calm/grazing reflections and direct sun glitter are
preserved. Lower scattering coefficients darken the body contribution. No new
render passes or texture targets, and no changes to Standard or cloud settings.

### Wave-pattern decorrelation

Realistic's 64 m spectral tile is now sampled at three offset, mildly rotated,
incommensurate scales. Squared weights sum to one to retain expected slope
energy; unresolved variance is carried through into the existing roughness
calculation. This is a shading-only approximation, not three independently
simulated cascades or a displacement field. Costs two extra texture reads,
no new passes or targets. Colour coefficients, reflection filtering/strength,
wind-patch settings and Standard remain unchanged. All 20 tests, typecheck
and production build pass.

### Mid-distance normal definition

Realistic adds up to 1.65× emphasis to already mip-filtered spectral normals
at 1.5–3 m pixel footprints, smoothly returning to 1× by 8 m/pixel and at close
range. This is an artistic normal-only emphasis, not increased physical wave
height. Colour, reflection parameters, roughness variance, FFT wavelengths and
Standard are unchanged. No additional samples or passes. Existing mip filtering
is retained to avoid restoring aliased subpixel waves.

### Independent wave fields — supersedes the two visual experiments above

Removed rotated/scaled copies and the 1.65× normal boost. Realistic now uses
two independently seeded 128² FFT fields, with 64 m and 89 m domains and the
same physical wavelength window and wind direction. Weights 0.8/0.6 retain
unit expected energy; filtered variance remains accounted for. These overlap
spectrally and are not the planned non-overlapping cascade implementation.
Colour and reflection code are unchanged. This doubles wave simulation passes
to 32 per update (30 Hz cap), approximately 854 KiB targets, while reducing
surface spectrum reads from three to two. Both fields are released on Standard
selection or failure. Visual repetition reduction is not guaranteed by the
numerical tests and needs continued visual assessment.

## Third option: Advanced (experimental, GPU-heavy)

Standard and Realistic remain selectable baselines. Advanced shares the exact
Realistic optics and radiance chunk (including approved dark blue coefficients,
Fresnel, sun-only glint, planar filtering and aerial coherence correction).
It changes wave generation, not the reflection architecture.

- Three independent 256² GPU IFFTs, 32/128/512 m domains, 0.35–64 m total
  wavelength range. Complementary smooth energy windows overlap at 3–5 m
  and 12–20 m without doubling spectral energy.
- Integer-hashed Gaussian phases instead of the sine hash. Analytic spectral
  derivatives packed as Dx+iDz in the second complex FFT channel; no central
  difference slope attenuation. Removes the extra square-grid micro-noise
  overlay in Advanced only. Unresolved variance still feeds roughness.
- Up to 60 spectral updates/s; 54 passes/update at 256². Approximately 5 MiB
  targets including mipmaps. Substantially heavier than Realistic; no measured
  framerate guarantee. No extra planar reflection captures.
- No mesh displacement or foam; higher-frequency normals can change the
  appearance of highlights even though reflection parameters are identical.
- Switching modes disposes inactive simulations. Saved selection flows through
  the existing Scenery/Water realism control in both planner and flight menu.

GPU validation passes: analytic cosine slope maximum error 0.000194;
short/medium/long band RMS slopes at 7 m/s are 0.08280 / 0.04452 / 0.001235.
This verifies computation, not a claim of MSFS-quality visuals or zero tiling.

## Advanced replaced with recovered Water Lab generation

At user request, the third option now uses `water/LabWaveField.js`, recovered
from `/tmp/ridgewings-retired-water.OsuP90/fjord-spectral-field.js`. Its actual
Phillips-style spectrum, seeds, 16/60 m domains, 128² resolution, analytic slopes
and staggered update scheduling are retained. Only render-target cube face/mip
restoration was hardened. CPU spectrum setup happens once; evolution and FFT
remain on the GPU. The old stochastic triangular tile blending and aerial
moment filtering are adapted in LabSampling/AdvancedWater. Current wind-patch
amplitude, roughness recipe and WATER_RADIANCE are retained, so this is not an
exact restoration of the complete old Lab look. Standard/Realistic are unchanged.
The 3-band JONSWAP implementation remains in source/tests for reference but is
not used by any selectable mode. The historical Advanced validation above
describes that superseded implementation, not the recovered Lab generator.

Advanced now includes lightweight wind-driven whitecaps: zero at/below 12 kt,
smooth onset through 28 kt, using the existing 3-second eased wind speed.
Irregular drifting noise gates energetic slope regions; unresolved foam fades
with pixel footprint. Foam uses diffuse scene lighting and replaces underlying
specular locally. This is an artistic breaking proxy, not simulated crest
compression or persistent foam history. No extra render passes. Standard and
Realistic, and Advanced's water optics outside foam, are unchanged.

## Fourth option: Photo reference

Separate `reference` mode uses supplied fjord photos as visual references only
(no image assets copied). Lab wave generation is retained; normal emphasis is
0.95 instead of Advanced's 1.25. Warped 1400×520 m procedural wind regions have
broader calm/rough contrast. Body scattering is modestly brighter and greener
than Advanced; local rough-water reflection coherence is slightly reduced while
grazing reflection and sun lighting remain shared. Foam thresholds are unchanged.
This is artistic photo-inspired tuning, not measured local wind or calibrated
photographic colour. Existing three modes are preserved. No extra GPU passes.

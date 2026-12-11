# Water v2 — experimental reflection pass

Use `?location=molde&aircraft=ls8&plan=1&water=v2`.
Omit `water` or use `water=legacy` for the existing renderer. Default gameplay
and showcase remain unchanged. Clouds, terrain, coast masks and approved
shallow imagery blending are unchanged.

## Implemented

- Full scene-linear, premultiplied cloud composition into the HDR reflected
  scene, without legacy 7.5% cloud opacity or cloud-only highlight compression.
- Sixteen deterministic Gaussian-slope (Beckmann) angular samples, with Fresnel
  and Smith masking weights. Surface roughness controls reflected directions.
- Camera-projected reflection directions replace the fixed UV distortion and
  blur. Actual pixel footprints and angular sample spacing control mip levels.
- Sky and terrain share the same filtered image; missing directions fall back
  to environment specular. No duplicate planar/environment specular layer.
- Existing 512-square reflection resolution and cloud marching budget retained.
- Optional `waterprofile=1` exposes asynchronous GPU timing on the canvas:
  `waterGpuTiming`, `waterReflectionGpuMs`, `waterGpuSamples`.

## Validation

Browser validation at Molde's initial 3,000-foot chase view showed substantially
more visible sky/cloud structure in the water, with no shader console errors.
An initial depth-assisted variant produced silhouette seams and was removed;
the final filter uses a continuous angular image instead.

Reflection capture/composite GPU timing snapshots: v2 5.61 ms (47 samples),
legacy 5.17 ms (19 samples). These are smoothed, non-simultaneous local readings,
not a controlled benchmark. They exclude the main water-surface draw and must
not be interpreted as total GPU cost or an FPS guarantee.

Focused tests cover opt-in routing at shader construction, preserved shoreline
injection hooks, legacy compositing, full-radiance v2 compositing, and timer
unavailability/disjoint handling. Production build succeeds.

## Remaining limitations

This is a first-stage prototype, not MSFS parity or a complete physical water
integrator. Planar capture cannot recover off-screen/occluded reflections or
the exact parallax of non-planar waves. Sixteen angular samples and a square
512-pixel capture still limit distant shoreline detail. Wind waves and the
underwater imagery approximation are unchanged. No FFT, reflection temporal
reprojection, adaptive resolution, or actual bathymetry has been added.

Before promoting to default, review low-altitude and grazing-angle motion,
different wind/cloud/time-of-day settings, and total frame GPU cost.

## Reflection refinement

The initial GGX sampler reproduced displaced mountain contours because taps
did not cover their actual solid angle. The revised mip footprint uses the
sample PDF and perspective projection Jacobian, as well as screen derivatives.
Beckmann slopes avoid the very long GGX reflection tails. The standard Three
direct-light BRDF is retained; this remains an approximation, not a unified
physical ocean integrator.

Subpixel wave-packet roughness converges to a stable RMS approximation while
large wind patches remain. Small, world-anchored glitter modulates the existing
direct specular term and fades to its mean below pixel resolution. No extra
glow, lowered overall reflection strength, extra reflection taps, or cloud/
shoreline changes were introduced.

Browser checks from several Molde chase angles compiled without errors and
showed finer sun-highlight texture and softer repeated terrain contours.
Some distant reflected terrain remains stretched/soft; do not call the planar
reflection limitations fully resolved. Total frame performance not remeasured.

## Distant filter transition

V2 now transitions from angular sampling to a centred prefiltered lobe between
2.5 and 9 km, limited to shallow viewing angles (normal/view dot 0.12–0.4).
The mip footprint grows to cover the full lobe as sample offsets collapse.
This avoids carrying distinct displaced silhouettes to the horizon. Fresnel,
cloud composition strength, sun glitter and the nearshore pass are unchanged.
The original renderer is unchanged. No additional captures or samples added.
Numerical tests check monotonic smooth activation, no nearby effect, and no
effect when looking steeply down at the water.

## Diagnostic comparison

Opt in with `waterdebug=1` alongside `water=v2`. Buttons switch in place between
the ordinary filtered water, flat planar composite with the water lighting
retained, raw sky/terrain capture, raw premultiplied clouds, roughness, and
filtered water with constant 0.18 roughness. Capture views are diagnostic:
their brightness is not a realistic water appearance. Default mode is zero
(normal water); the panel exists only with the explicit debug query.

Observed over Molde: bypassing angular/roughness filtering restores distinct
cloud and island shapes without the long curtain-like streaks. The roughness
visualisation itself contains strong elongated bands; fixed roughness removes
most of that patterned streaking but leaves broadly blurred reflections. This
implicates the spatial roughness field and its coupling to filtering, rather
than primarily the raw terrain/cloud capture. Raw captures still have limited
resolution. Camera orbit was retained between modes, though flight continued,
so this is a qualitative comparison, not a pixel-identical frozen benchmark.

Next corrective work should narrow and properly filter the spatial roughness
variation, then recalibrate reflection footprint spreading. Do not substitute
more global blur, weaker cloud radiance, or constant roughness as the final fix.

## Bounded environment roughness pass

V2 now uses a restrained environment-reflection roughness field: weather sets
the mean (0.14–0.20), spatial patches vary it by at most ±0.0175. Three broad
noise octaves are independently faded to their mean using screen derivatives.
This deliberately separates the aerial environment approximation from the
existing direct-sun wave BRDF, keeping sun glitter and resolved normals intact.
It is a practical approximation, not one unified physically exact BRDF.

The reflection filter now caps inverse-PDF tail footprints and uses a finite
central Beckmann lobe area as distant offsets collapse, instead of multiplying
each tail footprint by sixteen. Pixel minification remains a lower bound.
Cloud composite strength, shoreline blending, capture sizes and tap count
are unchanged; the legacy renderer is untouched.

Verification: 17 focused tests and production build pass. Browser shader error
log empty. Roughness diagnostic over Molde now shows subtle variation rather
than the previous strong curtains. Normal reflections still show distant
horizontal softness/banding, so this is not a claim of complete elimination
or MSFS parity. No controlled performance benchmark was performed.

## Camera rotation follow-up

Default gameplay selection now uses V2 unless `water=legacy` is specified;
this selection change did not change V2's shading parameters.
Added a perspective-Jacobian major-axis footprint minimum to the reflection
mip selection, since an area-equivalent footprint underfilters oblique sample
ellipses. Replaced the threshold-switched tangent frame with a continuous
upward-water frame. No extra texture taps/captures, cloud-strength changes,
shoreline changes, or direct-glitter changes.

Fourteen focused tests and build passed, browser shader error log empty.
Orbit checks show smoother reflected scenery, but some diagonal highlight
streaks remain visible even in planar-composite diagnostic mode (which bypasses
the angular reflection filter). They are not fully resolved by this change;
direct water lighting/wind roughness needs separate controlled evaluation.

## Wind patch visibility adjustment

At the user's request, increased environment roughness patch amplitude from
±0.0175 to ±0.0375. Mean weather-dependent roughness, derivative filtering,
projected footprint filtering, direct glitter, and cloud radiance are unchanged.
This restores stronger calm/ruffled contrast without restoring thresholded
wind stripes. Five V2 tests and production build pass; this small tuning pass
has not been separately visually compared in a controlled camera view.

## Directional distant footprint

Replaced distant collapse-to-centre/full-width isotropic mip filtering with
16 symmetric Gaussian-weighted samples along the projected major axis.
Mip width now covers the minor axis and major-axis sample spacing; screen
pixel minification is still enforced. The transition from nearby angular
integration is continuous, with normalized weights to preserve constant
radiance. The broad wind field, cloud strength, sun glitter, and shoreline
are unchanged. Capture and texture-sample counts are unchanged.

15 focused tests pass; production build passes. Browser orbit views render
without shader errors. Distant water still looks quite soft in the tested
cloudy conditions and diagonal direct-highlight streaks remain; no claim of
fully resolved realism or controlled before/after performance is made.

## Restore earlier wind character

Replaced the independent, narrow reflection roughness field with the original
wind-aligned warped patches, nested catspaws, gust curve, and unresolved wave
energy response. Each of the four noise domains is footprint-filtered first;
filtered gust strength rescales the reflection variance. This is a targeted
restoration of the earlier surface character, not a full shader rollback.
Calm versus gust roughness at full wind spans approximately 0.158–0.316 before
wave variance, instead of the previous narrow mean-centred variation.
Directional reflection filtering, shoreline blending, cloud radiance, and
direct sun/glitter remain unchanged. Fifteen tests and build pass. This pass
has not yet been visually compared at matched camera/weather settings.

## Separate terrain filtering

V2 now creates a second HDR mip pyramid containing premultiplied terrain RGB
and terrain coverage in alpha. Subtracting this from matching composite mip
samples isolates sky/cloud radiance without black silhouette contamination.
Terrain is sampled at the original planar UV, independently of sky angular
offsets, using a five-tap depth-aware kernel. Depth positions are reconstructed
with the inverse oblique capture matrix, saved before cloud projection reset.
Neighbour geometry differences reduce filter weights; premultiplied coverage
keeps subpixel shore silhouettes continuous. Reflection Fresnel is applied once.

This is a geometry-preserving planar approximation, NOT ray-marched finite
reflection rays. Terrain roughness affects the small kernel but does not model
the full physical scattering lobe. Cloud strength, wind field, direct glitter,
and shoreline imagery blending remain unchanged.

Cost: one additional 512px fullscreen pass/HDR target in gameplay, sixteen
additional terrain-separation lookups and a five-tap terrain/depth kernel per
water fragment. No extra terrain scene or cloud capture; performance is not
yet benchmarked. All 17 focused tests and production build pass. Browser
views from two headings compile without shader errors and show recognisable
terrain silhouettes; low-resolution reflection edges and streaks in other
water components remain visible. No claim of MSFS parity.

## Follow-up: wind-dependent reflection filtering

Reflection-only and sun-only diagnostic views isolate the diagonal streaks to
the reflection path. Fixed roughness largely removes them; the earlier suspicion
that direct sunlight was responsible is not supported by this comparison.
Removed derivatives of roughness-displaced sample UVs from mip selection: these
mixed wind gradients into the optical footprint. Geometry derivatives and the
analytic roughness footprint remain. The strong wind range, cloud radiance,
sun glitter and shoreline transparency are unchanged.

Terrain coverage now uses the same bilateral kernel as premultiplied terrain
colour, rather than retaining a stepped central alpha sample. Added reflection
and sun isolation modes, with fixed roughness restricted to its own mode.

Validation: 17 focused tests and production build pass; browser shader error
log is empty. Two viewing directions checked. Distant shallow-angle streaking
remains faintly visible, so this is an incremental correction, not a complete
elimination of reflection artifacts. No performance benchmark was performed.

## Bounded elliptical reflection footprint

Replaced the distance-dependent spiral/line sample interpolation with one
symmetric 4x4 Gaussian kernel. Bound the projected ellipse to 4:1 eccentricity
and 3.5% capture-width sigma, preventing unsupported long reflection columns.
This is a deliberate bounded planar approximation, not a full microfacet ray
integrator. Direct sun shading, cloud capture intensity, wind roughness and
shoreline transparency remain unchanged. Distant terrain colour and coverage
now share a distance-filtered mip level, reducing hard low-resolution fringes.

Seventeen tests pass, including symmetric-kernel energy and footprint bounds;
production build passes. Browser checked at two orbit angles with no logged
shader errors. Reflections are smoother and distant edges less harsh, but
broad elongated wind/reflection patterns remain visible; not artifact-free.

## Separate capture blur from wind and supersample geometry edges

The raw planar comparison retained compact cloud forms while filtered water
smeared them. Capture blur now uses a monotonic .11–.22 bounded roughness
response instead of inheriting the full .075–.45 material range. Direct sun,
wave normals, wind patches, cloud radiance and shoreline transparency are
unchanged. This is a capture-resolution compromise, not a physical BRDF change
for direct lighting.

V2 terrain/depth capture is doubled per dimension (1024px in gameplay, capped
at 2048). The original-sized composite resolves four colour/depth samples into
premultiplied terrain coverage. Clouds attenuate only sky in partial edge pixels,
avoiding darkening terrain during compositing. Cloud capture size is unchanged.
Geometry capture now has four times the pixels; GPU cost has not been benchmarked.

All 19 focused tests and production build pass. Browser verification shows
softer distant terrain edges and retained sun/wind detail; shader error log is
empty. Some broad reflection smearing remains, so no artifact-free claim.

## Surface-first aerial wind detail

Removed V2's gameplay-only .25–1.2 metre pixel-footprint slope cutoff. Actual
phase derivatives still filter unresolved waves and conserve their variance.
Added eight low-slope, irregularly directed/phase-modulated 5–28m wave groups;
their gain follows wind and gusts. This changes surface normals shared by sun
and environment reflections, not global reflection strength or additional blur.
Legacy slope cutoff and shoreline/capture work are preserved.

Browser view at approximately 3000ft shows more fine disturbance around the
sun reflection, though distant cloud reflections remain broad. This is not a
complete cure for the mirror-like appearance. 23 tests pass and build succeeds.
Eight additional procedural wave groups add fragment work; not GPU benchmarked.

## User-requested rollback

Rolled back the four recent rendering passes: surface wave additions, separate
capture-blur response and doubled geometry capture, elliptical kernel, and
sample-derivative/terrain-coverage filtering changes. Restored the earlier
wind-driven angular/directional filter and original capture resolution. Kept
diagnostic-only isolation controls and unrelated scenery/shoreline imagery work.
This deliberately restores the earlier rendering tradeoffs and artifacts.

One further user-requested step removes separate terrain reflection filtering:
terrain and clouds again share the angular/directional radiance filter. The
extra terrain capture target/pass is disabled. Strong wind roughness, shoreline
imagery transparency and unrelated scenery remain untouched. This is a targeted
reversal of the documented pass, not recovery of the unavailable original V2 file.

Another requested backward step removes the restored gust/variance-driven
reflection roughness. Reconstructed the preceding documented independent
three-octave field (1100/850m domain, .6/.3/.1 weights, .14–.20 weather mean,
±.0375 patch variation). Historical exact noise offsets are unavailable; this
is a parameter/behaviour restoration rather than a byte-identical checkpoint.
Direct lighting, shared directional filtering and shoreline remain unchanged.

Next requested backward step reconstructs the preceding centred distant filter:
angular samples collapse to the centre with full-lobe mip coverage instead of
the directional line quadrature. Independent roughness remains at ±.0375;
sun/glitter, clouds and shoreline transparency remain unchanged. As above,
this is reconstruction of documented behaviour, not an exact saved checkpoint.

One more requested backward step undoes the wind-patch visibility adjustment:
reflection patch amplitude returns from ±.0375 to ±.0175 (coefficient .035).
Mean roughness, filtering, sun, clouds and shoreline are unchanged.

Next backward step reverses the documented camera-rotation follow-up: removed
the major-axis mip footprint minimum and restored the threshold-selected tangent
frame. V2 remains the selected default so the user can view the restored shader;
no routing, shoreline, scenery, cloud or sun changes. This reconstructs the
earlier algorithm rather than recovering a byte-identical historical snapshot.

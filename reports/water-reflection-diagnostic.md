# Flat reflection diagnostic — 2026-09-23

## Directional sky detail trial

Opt-in water modes compare sky-probe radiance at the existing wave normal versus
the flat-water normal, at identical roughness. The bounded luminance difference
modulates sky-covered reflection pixels only; it fades near the sun direction and
with pixel footprint. No new waves, sun strength or body-colour changes. This
is a bounded contrast approximation, not a fully integrated environment BRDF or
an exact guarantee of unchanged frame-average luminance. It adds two existing
PMREM lookups and a terrain-coverage lookup, not a new capture pass.

Use `&waterlighting=1` for the non-persistent A/B checkbox. Enabled by default in
the three opt-in modes; Standard unchanged. Runtime shader rendered successfully;
29 tests, type-check and build pass. A stable same-camera A/B visual improvement
has not yet been established, so do not describe it as a proven quality gain.

## Clustered sun-highlight trial

Added a world-anchored, wind-advected two-scale noise modulation to the direct
solar contribution only. Symmetric thresholds keep the expected spatial gain
near one (not an exact per-frame energy guarantee); bounded gain gives darker
gaps and brighter clusters without another light. Pixel-footprint fading returns
to the averaged BRDF before clusters become unresolved. This is an artistic
finite-facet approximation, not a physically validated glint simulation.
Normal rendering was inspected near 2,930 ft: the highlight still has a broad
continuous core and the added breakup is subtle at that altitude. No claim that
the oval-core limitation is fully solved. Colour, main waves, sky/terrain
reflections and Standard are unchanged. 29 tests, type-check and build pass.

## Sun glint refinement

Opt-in water modes now mix up to 22% of the direct solar BRDF into a narrower
GGX component with moving world-anchored capillary normals. This is a practical
two-scale approximation, not a measured ocean glint model. It replaces part of
the broad lobe, rather than adding another light or multiplying all reflections.
The existing sun direction, weather attenuation and light colour still apply.
Derivative-based normal variance broadens undersampled glints, and the added
component fades out between 1 and 5 metres per pixel. No screen-space random
flashing, emissive points, or extra render target is used. Main wave spectra,
body colour, terrain/cloud reflection strength and Standard are unchanged.
The .07 roughness floor is an approximate finite-sun safeguard, not an exact
integration over the solar disc. Based on microfacet reflection principles:
https://www.pbr-book.org/4ed/Reflection_Models/Roughness_Using_Microfacet_Theory

## Wave-coupled terrain outline correction

The pixel-footprint-only terrain coverage override below was superseded after
the user's low-altitude screenshot exposed a pasted-on silhouette. Coverage now
uses the same perturbed UV and roughness footprint as reflected radiance.
The old fixed .004 UV offset was replaced with a single-depth reflected-ray
reprojection: reconstruct captured terrain with the actual oblique inverse VP,
estimate its distance along the flat reflection ray, and project the endpoint of
the wave-normal reflected ray. Sky uses a distant endpoint. Large excursions,
below-horizon rays and invalid projections fall back to the planar lookup.
This is not ray tracing and cannot solve disocclusion/off-screen geometry.
Colour, wave spectra and reflection strengths remain unchanged. Standard is
unaffected. 29 tests, type-check and build pass; browser render and camera rotation
checked. The exact low-altitude position in the screenshot was not reproduced.

## Terrain/sky coverage separation

Realistic, Advanced and Photo Reference now request a premultiplied terrain RGB
and coverage mip pyramid from the existing depth-classified reflection capture.
The composite minus that terrain contribution supplies the sky contribution.
Each is normalized by its own coverage, with confidence fading near empty layers.
Radiance retains the original roughness footprint; terrain/sky coverage uses the
pixel footprint rather than the larger roughness footprint to limit boundary bleed.
This is coverage-aware filtering, not reflected-ray/depth reconstruction, and
cannot recover geometry outside the capture or sky entirely hidden by terrain.

One extra fullscreen pass and mipmapped half-float target are used only in the
three opt-in water modes. Standard skips the pass and releases the target.
Cloud sampling remains 512². Colour, spectra, Fresnel, cloud attenuation and sun
glitter are unchanged. 29 tests, TypeScript and build pass. Photo Reference was
selected in the live UI and rendered through a camera rotation successfully.
Residual thin shore-edge lines remain visible; no claim of full shoreline repair
or measured GPU performance improvement is made.

## Capture fidelity follow-up

Gameplay now captures terrain at 768² (previously 512²); the existing reflector
MSAA remains enabled. Cloud output is independently capped at 512² with a .75
resolution scale: 384² rays instead of 256². Showcase settings are unchanged.
Cloud targets resize only when their requested size changes. No new temporal
history, extra scene pass, wave change, colour change or reflection-strength
change was introduced. Existing reflection LOD compensation remains in place.

27 tests, water type-check and production build pass. Raw-cloud and normal-water
views rendered successfully in the browser. Clouds still show limited fine
detail: this is a bounded capture-resolution improvement, not a claim that cloud
alignment, radiometry, or depth-aware shoreline separation is now solved.
Capture pixel/ray counts increase 2.25×; this is not a 2.25× total-frame cost.
No controlled before/after GPU timing was obtained in this pass.

Enable with `&waterreflection=1` on the Molde gameplay URL. This is opt-in,
does not persist a water setting, and leaves the four production modes unchanged.
The panel selects approved shading, an unfiltered flat composite, terrain-only
coverage, or raw premultiplied cloud radiance. Magenta marks missing capture UVs.
Raw cloud mode intentionally omits terrain occlusion and is not a final-water preview.

## Live observations

- Tested the initial eastward fjord view, a downward island view, and an oblique
  fjord view by dragging the chase camera in a separate diagnostic tab.
- No obvious inverted mirror or magenta capture-boundary failures in those views.
  This is a limited visual check, not a measured all-angle alignment guarantee.
- The terrain-only view exposes narrow, visibly stepped reflected shoreline
  strips. Open water being black is expected: it masks reflected sky. Small low
  islands at aerial viewing angles do not produce large mountain-like reflections.
- Raw clouds already have visibly coarse/blocky edges before water roughness,
  mip filtering or slope offsets. The cloud capture is therefore a concrete
  quality bottleneck; changing surface blur cannot recover its missing detail.
- Cloud positions respond to the camera rotation, but exact feature-to-feature
  alignment and temporal stability require a controlled stationary-camera test.
  Do not claim these are fully validated from the sampled views.
- Existing composite still suppresses and compresses cloud radiance. This pass
  deliberately does not change that, the capture budget, waves, colour or Fresnel.

## Checks

26 water tests pass, including diagnostic compilation through all four modes,
runtime mode switching, and existing standard-shader preservation checks.
Water TypeScript check and production build pass (existing large-chunk warning).

## Next implementation priority

Improve capture fidelity/coverage handling before grading reflections: isolate
terrain coverage from sky, validate stationary reflected cloud ray correspondence,
then establish a bounded cloud capture quality budget. Do not increase global
reflection strength or blur to compensate for the observed capture limitations.
# Distance-filtering test — 23 September

Removed the redundant whole-band slope fades in Advanced and Photo reference.
Both Lab fields already use textureGrad with independently scaled UV derivatives:
fine ripples filter before longer waves, and filtered second moments retain lost
variance in roughness. Broad wind modulation remains unchanged. No colour,
radiance, sun, generator, or Standard changes; no extra samples or passes.
At small footprints the previous fade was already one, so close-view sampling
is unchanged. At larger footprints resolved slopes can now survive. This is a
targeted filtering test, not a claim of verified visual improvement at 600 ft.
30 water tests, water typecheck and production build pass.

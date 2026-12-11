# Approved water baseline — 2026-09-22

User approved standard water with restrained fine chop. Preserve its appearance
unless explicitly asked to change it. Source: showcase-fjord.js,
showcase-water-spectrum.js and showcase-water-reflection.js; shoreline imagery
blend remains in shoreline-imagery-blend.js.

Retired V2/lab implementations and their exclusive diagnostics/tests were removed.
Old water=lab and water=v2 URL parameters no longer select alternate renderers.
Unrelated river/inland/fallback water is not part of this experimental cleanup.
Temporary recovery copy: /tmp/ridgewings-retired-water.OsuP90 (not permanent storage).

Second highlight diagnosis: environment.js creates a blue directional skyFill
opposite the sun (elevation component .62, daylight intensity .06–.12). Standard
water retains reflectedLight.directSpecular, so that fill can generate its own
specular lobe. This is a code-supported likely cause; no isolated light A/B test
has been performed. Lighting is unchanged. A subsequent authorized fix should
remove only fill-light specular on water, preserving its terrain illumination
and the true sun highlight.

Validation: 13 focused tests and production build pass.

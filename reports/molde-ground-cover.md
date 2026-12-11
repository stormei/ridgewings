# Molde ground-cover replacement — 22 September 2026

## Current decision: canopy disabled

Following user feedback about poor visual benefit and a large performance hit,
gameplay no longer imports or creates the Molde canopy. No canopy mask fetch,
geometry generation, terrain resampling, or canopy draws occur. The inexpensive
terrain material detail remains. Experimental source/data are retained for
reference, not loaded by gameplay. Bjorli/Vågå trees are unchanged.

Generic building materials now use a softer foundation shading falloff and
different roof roughness for tile/slate, metal and felt. Existing world shadows
are retained without increasing their resolution or draw budget. These are
small material refinements, not a claim of a dramatic scenery upgrade.

## Follow-up: low woodland canopy

### Coverage correction

The initial coverage was inadequate: closed-way-only OSM extraction omitted the large woodland multipolygons. The regional completion pass recovered 80 polygon parts and preserves inner rings as clearings. Rebuilt coverage is 214,782 safe cells (about 55 km²), with 13,392 within 2.4 km of the airport origin instead of eight. This is coverage data, not geometry rendered all at once.

Runtime still caps nearby batches at 24. Mesh spacing is now 8 m (eight triangles per cell, at most 49,152 triangles across 24 full batches), with incremental refresh no more often than ten seconds unless invalidated by new imagery. Browser telemetry confirmed 24 batches and 6,856 triangles loaded near the start, with no reported errors. Low-altitude visual quality and matched-view FPS remain to be evaluated; counts alone do not prove the aesthetic result.

Added `molde-canopy.js`: connected, opaque low canopy surfaces over conservative mapped woodland cells, using the visible terrain sampler rather than a separate coarse height lookup. Boundary vertices taper below ground; interior relief is approximately 2–6 metres. Image-derived colours, rough lighting, and filtered mottling keep the surfaces from becoming a bright green carpet. This is estimated massing, not individual trees or surveyed canopy height.

`scripts/build-molde-canopy.mjs` precomputes 596 safe 16-metre cells, testing at 4-metre spacing against the existing woodland/road/building/airport masks. Coverage is intentionally incomplete: closed woodland polygons only, no guessed garden coverage. Runtime loads a small cell list rather than the full vegetation polygon dataset. At most 24 nearby geometry batches are retained, no cast-shadow or transparent leaf pass. Geometry refreshes incrementally against the visible terrain. The Trees setting also controls these patches.

Build and five focused tests passed. Gameplay loaded without reported errors; the airport-start view contained only 3 batches / 256 triangles, so this is not a full-city visual or FPS validation. Existing individual Molde trees remain disabled.

The scattered Molde tree pass is disabled following visual feedback about floating trees and performance. Its source data and module remain available for future work but are no longer imported by gameplay. Bjorli and Vågå keep their existing vegetation.

Molde instead uses two irregular world-space noise scales in the existing terrain material. Conservative photographic greenness limits colour modulation and normal relief, with distance and pixel-footprint filtering to suppress distant shimmer. This adds no objects, terrain displacement, textures, or draw calls. It does add a small amount of fragment-shader work.

This is an approximate surface treatment, not an accurate vegetation map. It cannot add tree silhouettes, restore missing photographic resolution, or guarantee semantic separation of every roof and lawn. Clouds, water and bridge geometry are unchanged.

Validation: production build passed; browser gameplay initialized with `vegetationMode=terrain-material-only` and no reported shader errors. Main game bundle is approximately 3.21 MB versus 6.65 MB with the tree dataset imported. No matched-camera FPS benchmark was performed.

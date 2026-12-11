# Molde urban coverage

21 September 2026: added a generic city layer with 10,526 mapped footprints, alongside the existing researched landmarks. Source: OpenStreetMap contributors / Geofabrik Vestlandet extract 2026-09-20, ODbL-1.0. Regenerate with `node scripts/build-molde-urban.mjs` after rebuilding detailed city data so exclusions remain current.

Scope: the available urban extract, 7.04–7.32° E and 62.728–62.775° N. This is not the entire Molde municipality or a completeness guarantee. Small structures under 12 m², invalid/open rings, tagged construction and building parts are filtered. Detailed landmark IDs and footprints substantially contained within them are excluded. Complex multipolygon courtyards and overlapping generic ways are not fully resolved and require later audit.

Heights: 9,032 generic footprints lack height/level tags and use type-based defaults. Other heights use mapped height or floor count; floor counts are converted at 3 m per storey. Untagged colours are deterministic muted defaults, not visually verified. Simple rectangular houses receive gabled roofs; irregular footprints currently use flat roofs. No Google textures/meshes are included.

Runtime: gameplay Molde uses spatially batched cells, loads at most one cell per update, waits for terrain heights, resamples changed terrain, renders within 7 km and releases cells beyond 8 km. Nearby cells can cast shadows. Shared vertex-colour material avoids per-house draw calls and texture allocations. Terrain is sampled at each building centre; foundations on steep slopes remain approximate.

Validation: every generated building checked for finite geometry and colour attributes; tests cover unique IDs, detailed-ID exclusion, terrain readiness, batched loading, eviction and disposal. Browser coverage preview inspected on flat test ground. Real flight performance and hillside placement are not yet validated end-to-end. Bridge/cloud/water settings unchanged.

This is city-wide base coverage, not 10,526 individually researched landmark-quality models. Further fidelity work should focus on prominent buildings, height data and slope foundations.

# Ordinary Molde buildings — appearance pass, 2026-09-22

## Follow-up: material depth and silhouettes

Added restrained tile/metal/felt surface variation, differentiated window panes,
filtered clapboard lines, eave/foundation shading, narrow 18 cm fascia overhangs,
and one small chimney or vent where its corners fit inside the footprint. These
are estimated details, not surveyed building features. They remain in the same
spatial-cell batches. Browser asset preview and gameplay report no shader errors.

Found that the shared ground shadow was restricted to the aircraft's 28–44 m
frustum and faded at altitude. Molde gameplay now blends to a 1.1 km-wide,
ground-focused shadow frustum between 120 and 240 m above terrain, with sun/cloud
cover affecting strength. Uses the existing 2048 shadow map, not a second light
or larger texture. This changes scenery shadow allocation, not cloud rendering.
Full close-city flight/performance comparison remains for follow-up validation.

## Evidence and limits

The 10,526 retained OSM footprints contain only four explicit wall colours and
one explicit roof colour. This pass is a typological approximation, **not** a
claim that every address has been photo-verified. Source remains the existing
Geofabrik Vestlandet/OSM extract. No additional Google imagery or meshes used.

The generator now retains building use, levels, roof shape/height, material tags,
and whether roof shape was mapped. Mapped colours take precedence. Unmapped
wall finishes use stable, building-type-specific estimates: predominantly pale
houses, some muted ochre/red/brown/blue-grey, and restrained apartment/industrial
finishes. Existing red/grey/charcoal roof variation is retained.

## Geometry and rendering

- Pitched roofs now work on suitable notched/irregular footprints, not just four-corner rectangles.
- Gabled, hipped/pyramidal and single-slope roof forms are supported within conservative footprint limits.
- Roof planes are clipped against triangulated mapped polygons; no bounding-box roof fills courtyards or expands the footprint.
- Gables use wall colour. There is no hidden horizontal cap under a pitched roof.
- Mapped total heights include the roof; estimated heights remain eaves-height estimates.
- Simple window/trim/foundation rhythms are shaded on the wall surface, without extra window meshes or draw calls. Fine detail fades at distance using pixel derivatives.
- House, garage, terrace, apartment and warehouse previews inspected in browser.

The original 350 m batching, streaming and visibility limits remain. No custom
landmark, bridge, clouds, water or terrain imagery changes were made. Roof ridge
direction is still inferred from the footprint's longest edge; exact roof
complexity and facade layouts need individual observations to improve further.

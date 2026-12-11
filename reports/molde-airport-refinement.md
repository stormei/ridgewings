# Molde Årø airport refinement

Date: 2026-09-21

## References inspected

- [Google Maps terminal Street View](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=62.74695,7.26110&heading=170): imagery labelled July 2024. Dark horizontal terminal cladding, tall glazing, projecting roof and elevated landside entrance were visible.
- [Google Maps airport aerial view](https://www.google.com/maps/@62.74625,7.25965,19z/data=!3m1!1e3): terminal, service buildings, hangars and apron equipment arrangement. Capture date not established.
- [Google Maps tower aerial view](https://www.google.com/maps/@62.74367,7.26655,20z/data=!3m1!1e3): overhead and tilted 3D views used to distinguish the low service wing from the narrow tower on its eastern portion.
- [Airport aerial photograph](https://www.bbcairport.com/uk/airport/molde-airport-aro/): credited to Wiggo Hovde. Supports broad building colours, hangar roofs and apron equipment types; photograph date not established and it is not treated as a current equipment inventory.
- [Avinor parking overview](https://www.avinor.no/flyplass/molde/info/parkering/oversikt-p-omrader/): upper P1 access to the terminal second floor and lower P0 access support the elevated entrance arrangement.

## Implemented

Six original procedural models replace generic building shapes, retaining mapped footprints and orientation:

- Terminal: dark cladding, long glazed frontage, roof overhang, panel detail and elevated landside link.
- Tower: low service wing with narrow raised shaft, glazed cab, projecting hipped cap, platform rails and antenna. The earlier full-footprint tall extrusion is removed.
- Two hangars: blue/white and brown/grey finishes, pitched roofs and large segmented doors facing the apron.
- Operations/service hall: dark finish with salmon-toned band, upper windows and panel detail.
- Small apron service building: white walls and roof with service doors. Its exact tenancy/use is not established.

Added parked boarding stairs, baggage carts and apron light masts beside the buildings. No aircraft, runway markings or taxiway changes were added. The two additional authored buildings are excluded from generic urban rendering to avoid duplicate geometry.

Materials use original procedural surface detail. No Google photographs, textures or generated meshes were downloaded or embedded. Existing map-data attribution remains applicable.

## Validation and limits

Browser preview checked the tower close-up and the complete terminal-side building row. Automated checks cover finite geometry, bounds, mesh budgets, shadow flags, disposal and integration. Preview uses flat neutral ground; this is not a full in-flight terrain-contact verification.

Footprints come from local OSM data. Heights, fine architectural details and individual equipment positions are visual approximations, not surveyed/as-built measurements. Equipment is placed within observed apron-side service strips rather than claimed to occupy exact present-day positions. Roof colour and building form are reference-based, not a photogrammetric replica.

Brunvoll bridge, water, clouds and terrain configuration remain untouched by this airport change.

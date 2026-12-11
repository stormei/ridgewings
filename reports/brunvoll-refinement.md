# Brunvoll reference-based refinement

21 September 2026. Headquarters and factory only; connecting bridge and mapped geographic placement unchanged.

## References inspected

- [Street View facing headquarters](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=62.74698,7.25284&heading=340): visible capture date August 2024. Pale upper office wings, dark framed glazing, central rotunda, terrace railing and lower frontage.
- [Street View facing factory](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=62.74698,7.25284&heading=160): August 2024. Grey-beige hall panels, high narrow windows, panel divisions, pale lower office frontage and blue accents.
- [Factory overhead](https://www.google.com/maps/@62.7460613,7.2535924,18z/data=!3m1!1e3): dark northern and grey southern roof fields, regularly spaced small rooflights and stepped perimeter. Capture date unknown; copyright year is not capture date.
- [Completed headquarters project photographs](https://byggeprosjekter.bygg.no/2016-more-og-romsdal-prosjekter/brunvoll-hovedkontor-og-kompetansesenter/2425273): 2016 publication, visually compared with August 2024 Street View. Curved glazed middle and recessed terrace-facing upper wings. Older aerial headquarters imagery shows the predecessor industrial roof and was not used to reconstruct the completed headquarters.

## Implemented

- Dedicated batched building geometry replaces generic extruded office/factory treatment for these two IDs.
- Headquarters: lower mapped podium, recessed upper wings, connected glazed rotunda, terrace rail, fine mullions, grey roof plates and pale framing.
- Factory: mapped perimeter retained, differentiated dark/grey roof fields, clipped rooflight distribution, panel seams, clerestory windows and pale/blue road-facing office accents.
- Original procedural material textures only. No Google geometry or photographic textures copied into the game.
- Up to eight material batches per building; shadows retained. Existing bridge code and data are untouched.

## Verification and limits

Inspected browser previews at `/tests/brunvoll-preview.html` and `?hq=1`. Geometry tests check finite positions/normals, bounded dimensions and batching. These remain flight-simulator approximations, not measured architectural replicas: exact courtyard depth, roof equipment, rear elevations and later factory changes require drawings/newer photographs. Reflective glazing depends on the scene environment; the isolated preview deliberately has simple lighting and is not a gameplay reflection test.

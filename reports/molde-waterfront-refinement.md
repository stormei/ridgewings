# Seilet, Bjørnsonhuset and Aker Stadion

Reference review and original procedural model revision, 2026-09-21.

## Sources actually inspected

- [Scandic exterior photograph](https://www.scandichotels.com/en/hotels/scandic-seilet): full exterior image viewed. Continuous reflective curtain wall, fine mullion grid, inclined crown, waterfront balcony stack and mast. This contradicts the previous beige building with isolated dark windows.
- [Bjørnsonhuset photograph by Løken, 19 July 2018](https://commons.wikimedia.org/wiki/File:Bj%C3%B8rnsonhuset,_Molde.jpg): slanted pale stone walls, horizontal slab joints, recessed glazing and entrance canopy.
- [Google aerial view](https://www.google.com/maps/@62.73315,7.1443,19z/data=!3m1!1e3): the connected hotel/cultural-house footprint and its waterfront orientation. No capture date established.
- [Molde FK official aerial photograph](https://www.moldefk.no/AkerStadion): continuous rounded dark metal canopy, blue seating, pale exterior bands and glazing.
- [Molde FK construction/material account](https://www.moldefk.no/AkerStadion/byggetrinn/byggetrinn): light and dark Portuguese granite, glass and aluminium.

## Changes

Seilet/Bjørnsonhuset now share an original custom mesh aligned to the existing mapped axis. Tall hotel end faces the fjord, with a tapered plan and sloping crown. Broad glass walls replace punched windows; real mullions, balcony slabs and mast refine the silhouette. The glass uses a dielectric physical material with clearcoat and the existing scene environment, not a baked blue photograph. This is opaque backed glazing, not a simulated interior or a new local reflection probe. It inherits available environment reflections; precise reflections of neighbouring buildings are not implemented.

Bjørnsonhuset has a distinct low stone land-base, inclined walls, dark roof, stone courses, entrance glazing and canopy. It is included in the combined mapped Seilet footprint rather than duplicated as a separate generic building.

Aker Stadion retains its mapped outline and open bowl. Its flat roof ring is replaced with a rounded/sloping metal canopy; façade bands, dark lower panels, piers and roof-edge floodlights are added. Penalty areas, six-yard boxes and goal frames supplement the pitch markings.

No source photos or Google meshes/textures were embedded. Surface detail is original procedural material work. Existing map-data attribution still applies.

## Verification and remaining limits

Browser-isolated previews inspected Seilet/Bjørnsonhuset and the stadium. Geometry/integration tests and production build are run separately. These are reference-based improvements, **not picture-perfect surveyed replicas**. Exact room/balcony layout, stone slab dimensions, signage, fine stadium seating and some roof dimensions remain approximate. Preview verification does not establish perfect terrain contact in every live flight.

Airport, Brunvoll bridge, clouds and water settings are unchanged by this revision.

## Second Seilet review

The first revision incorrectly treated the entire inclined face as metal. Further inspection of [Structurae's close-up](https://structurae.net/en/structures/scandic-seilet-hotel) and [KTV's aerial photograph](https://ktvgroup.no/en/facade-and-window-cleaning-of-the-hotel-scandic-seilet-i-molde-with-ktv-working-drone/) shows glazing on that incline and a separate small opaque crown. This is corrected. Browser inspection covers both the broad side and the inclined landward face.

Additional changes: finer horizontal window divisions, subtle stable spandrel/vision-panel variation, recessed glazed balcony end, wrap-around railings with vertical posts, tapered glazed podium and aligned support piles. Seven material batches, with no new runtime reflection pass. Geometry, room modules and balcony dimensions remain estimates; photographs are references, not embedded textures. Full in-game terrain/water contact and exact neighbouring-building reflections are not verified by this isolated preview.

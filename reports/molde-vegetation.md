# Molde vegetation — 2026-09-22

## References inspected

- Google Maps satellite view centred at 62.7508, 7.2043, zoom 15: woodland strips between Hauglegda/Nordbyen and Fuglset, green garden plots and clear roads/playing fields. Capture date not established.
- Google Street View near 62.7466, 7.2058: panorama labelled **1 Elvaskaret, July 2024**. Leafy garden trees, hedges, grass slopes and a wooded hillside are visible. Species cannot reliably be identified from this single view.

Google images were used as visual references only, not downloaded or traced into
redistributed textures/geometry. This is a regional approximation, not an exact
survey of all gardens or individual trees.

## Data and implementation

Extracted from the already-downloaded Geofabrik Vestlandet OSM PBF (2026-09-20):
598 land-cover/park/exclusion areas, 190 mapped individual trees, 5,101 road/path
ways and 11,588 building footprints. Source: © OpenStreetMap contributors, ODbL.
Coverage: longitude 7.03–7.34, latitude 62.72–62.80.

The existing vegetation system was only enabled for Bjorli and Vågå. It is now
enabled for Molde, using mapped woodland and sparse park planting plus imagery
classification. Mapped tree points receive priority. Procedural woodland/garden
positions are estimates, never represented as individually surveyed trees.
Existing birch geometry is a broadleaf proxy; spruce/pine are woodland proxies,
with leaf-type tags honoured where available. No hedge meshes added yet.

Water, building footprints plus 5 m, road/path buffers, open fields, pitches,
parking and mapped airport surfaces veto placement. An additional runway safety
rectangle excludes trees 150 m either side and 220 m beyond the runway ends.
Unmapped areas outside extract coverage receive no generated vegetation.

Limitations: this extraction handles closed ways, not all multipolygon relations;
some woodland gaps may remain. Geometry and imagery classification are conservative
and can omit real trees. No perfect per-species match or exact street-tree inventory
is claimed. Rendering retains existing instance caps, LODs and incremental build.

Validation: 13 vegetation/mask/batching tests passed; production build passed.
Live Molde gameplay reported 5,412 mid-detail instances and 128 near-detail
instances built, with 9,664 candidates rejected by mapped safety masks. These
are built-instance counters, not a claim that all trees are simultaneously visible.
No browser errors were recorded. A full low-altitude city-wide placement and
performance survey has not been completed.

# Vegetation studio — first version

Open `/?location=molde&aircraft=ls8&vegetationeditor=1`, or use the Scenery
menu link. The airport selector includes all seven Norwegian destinations.

Choose New area, then drag with the Paint tool. Brush radius controls each
stamp; overlapping stamps form one selected area without stacking density.
Select areas on the ground or in the list. Erase affects only the selected
area. Each stroke is one undo action. Spruce, pine, birch, mixed woodland and
scrub have separate selections. Existing circular saves remain supported.
Select its species
mix, radius, density, height variation and random seed. Exclusion circles veto
trees in other studio areas. Undo/redo covers edits. Orbit, pan, zoom and top
view use the same streamed scenery as gameplay.

Saving is per-airport browser localStorage. Tick **Use saved areas in gameplay**
and save to enable that location's layer. Export JSON for backup; imports reject
other-airport files. No existing presets or scenery data are overwritten.

The shared editor/game layer caps candidates at 2,500. Opaque, merged low-poly
trees are instanced by species in 480 m cells, with frustum culling and an
approximately 1.8 km distance cutoff. No per-tree shadows or alpha foliage.
Grounding refreshes only on terrain revision or edits, at up to 100 samples
and a 2 ms sampling budget per frame. Unchanged instance buffers stay untouched.
Water/runway are excluded;
roads and buildings require manual exclusion circles. Existing procedural trees
are hidden in the studio, but remain governed by existing settings in gameplay.

Limitations: simple low-poly trees, circular brush stamps (no polygon tool), no map-derived road or
building exclusions, no cross-browser/server saves, no reusable named style
library or showcase integration yet. This is a placement/performance foundation,
not a photorealistic forest renderer. Ground contact can update after terrain
streaming; verify slopes near the chosen viewing distance.

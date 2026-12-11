# Storgata 33 material preview

This isolated look-development pass uses two 1,254 × 1,254 AI-generated base-color maps for red painted render and weathered copper. The mesh retains all 1,042 triangles and the same triangle positions at 0.1 mm comparison precision. The fitted geometry comes from the earlier candidate. The paint texture, color variation and copper patina are inferred from photographs. Exact material colors, weathering, signage and façade details remain unverified. This pass covers one building.

## References and license

- Ssu's street-level photograph from 11 July 2023 informed the paint and façade appearance. [Storgata 33, Molde](https://commons.wikimedia.org/wiki/File:Storgata_33,_Molde.jpg)
- Wolfmann's rooftop overview from 3 September 2026 informed the copper appearance and corroborated the red façade. [Molde town centre overview](https://commons.wikimedia.org/wiki/File:MOLDE_Norway_2026-09-03_R%C3%A5dhuset_(1966)_R%C3%A5dhusplassen_Sparebanken_(1954)_Storgata_Mac%C3%A9-kvartalet_Torget_sj%C3%B8fronten_(harbour)_etc_Romsdalspanoramaet_(seen_from_R%C3%A5dhustaket_town_hall_rooftop)_IMG_1014.jpg)

Both reference photographs carry CC BY-SA 4.0. The generated maps are treated as adaptations under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The prompts use the photographs as appearance guides. Original photograph files are absent from the exported GLB. See the [candidate report](../candidate-report.md) for geometry provenance and [generation prompts](prompts.md) for the texture changes.

## Replay and verification

Run `node experiments/molde-centrum-reconstruction/material-preview/install.mjs /private/tmp/molde-centrum.aUPz8R` from the project root with the existing disposable Molde stage. Serve that stage with Vite and open `/storgata-texture-review/index.html`. The installer adds the game variant through the `facadeTextures=1` query parameter. The simulator defaults to the existing model. Re-export the asset with Blender in background mode using `apply-textures.py`.

The side-by-side WebGL review loaded both maps and showed visible changes in the roof and walls under shared lighting. The isolated simulator loaded the alternate GLB and reported two more textures. The two fixed simulator captures showed no discernible change on the building, so the close-up comparison is the verified visual result. This was a material-only preview and did not rerun the district acceptance gates or open the reserved views. [Geometry and texture payload checks](evidence/geometry.json)

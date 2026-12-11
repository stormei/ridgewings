# Continuous Molde centre–Roseby survey

[Open the standalone viewer](http://127.0.0.1:4192/molde-waterfront-survey/). The user requested a wider area after reviewing the Moldegård–Roseby pilot. This pass extends west and slightly south to connect the existing centre view, Torget and Sjøfronten, and the Moldegård industrial shoreline to Roseby. The viewer retains orbit, zoom, the selectable driving-route overlay, and the original three camera presets, with a fourth preset for Molde centre. It has its own local route.

## Extent and data

The viewable rectangle grows from **1.20 to 2.34 km²**. The extension spans **E 405550–407500 m, N 6957200–6958400 m**, ETRS89 / UTM32, with NN2000 elevations. The mapped mainland occupies 1.729 km². Geovekst’s published tile envelopes cover 99.988% of that mainland. The bake used 29 RGB COPC files from project 6648, acquired 26 August 2026. Eighteen were already cached and eleven new files added **408.2 MiB**. The mask uses the existing OpenStreetMap-derived coastline.

The colour raster directly sampled **27,660,938 of 27,661,187 mainland texels**, or **99.9991%**. Small sampling holes were filled from neighbours within 1.5 m. Source and triangulation are the same throughout the extent, including the area that previously fell between the two separate viewers. The result has 86 nonempty runtime tiles, an optional overlay of 73 mapped driving ways, and 0.75 m, 1.5 m and 3 m geometry levels. Tile borders matched at every one of 201 knots on all **150** shared edges. The full browser tile payload is **17.73 MiB** and its conservative first-view tile-and-manifest upper bound is **4.15 MiB**. [Exact extent and source tile list](extent.json) · [Bake evidence and source hashes](bake-measurements.json) · [Seam and payload checks](asset-validation.json)

The acquisition captures roofs, visible surfaces, and street colours. The heightfield continues to stretch steep walls and trees in close views. Apertures, overhangs, and exact façade geometry need other sources. The acquisition-time shadows remain in the aerial texture, and the viewer has visible edges at the survey boundary. The registration check verifies the viewer transform relative to its source coordinates. Absolute positioning and elevation accuracy still require independent controls. [Geovekst project report and CC BY 4.0 terms](https://hoydedata.no/LaserServices/REST/DownloadPDF.ashx?projectId=6648) · [OpenStreetMap and ODbL](https://www.openstreetmap.org/copyright)

## Reproduce

From `area-photogeometry/`, use the existing GIS Python environment to run `bake-pilot.py <29-COPC-source-directory> extension/viewer/bundle extension/extent.json` and `check-pilot.py extension`. The raw files stay outside the served root. Run `node extension/stage.mjs /private/tmp/molde-centrum.aUPz8R` to build the viewer from the pilot code and install it in the marked disposable root. The extension keeps the earlier pilot and the original Molde centre viewer available at their existing URLs.

## Verification

The extension retained **1,939,248 of 1,939,248** sampled pilot heights in the six fully overlapping tile rows. The original pilot and the expanded viewer both passed the three paired 12 s orbit sequences on Apple M5 / ANGLE Metal at 1280 × 720, DPR 1. The extension measured **16.70–16.80 ms frame-gap p95**, **16.80 ms p99**, and zero frames over 50 ms or scored WebGL errors. The initial approach transferred **1.55 MiB** of tiles and metadata, excluding the shared rendering libraries. [Paired browser data](evidence/fit.json.gz) · [Wide approach](evidence/pilot-approach.png) · [Waterfront](evidence/pilot-close.png) · [Overhead](evidence/pilot-overhead.png)

Both reserved camera captures rendered all 86 base tiles with zero WebGL errors. The west-facing view and continuous coastal view showed the centre-to-Roseby join without visible tile cracks. Their evidence comes from the same 2026 acquisition. Survey edges and vertically stretched walls remain visible, particularly in close or shallow views. [West-facing reserve](evidence/centreWest.png) · [Coastal reserve](evidence/continuousCoast.png) · [Reserve results](evidence/reserve.json)

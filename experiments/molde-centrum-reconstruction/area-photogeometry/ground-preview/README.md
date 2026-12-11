# Molde waterfront ground texture

[Open Free Flight in the texture preview](http://127.0.0.1:4209/?location=molde&aircraft=as33&groundtexture=1&shoreblend=0).

This isolated preview applies the survey's RGB colour to Flightline's existing terrain via its terrain shader. It uses the same simulator terrain and separate 3D objects at all altitudes. Molde buildings and authored frontages, trees, traffic, and water render through their existing systems. Departure is over the fjord at 1,100 ft AGL, heading 285°, for Free Flight without a saved launch plan.

The source is the [continuous centre–Roseby survey](../extension/README.md) from Geovekst project 6648 (26 August 2026, CC BY 4.0). The preprocessing reprojects the existing RGB tiles into Flightline's horizontal coordinates at 0.5 m spacing, feathers the valid coverage over approximately 24 m and masks 2,262 footprint records (including overlaps) from the project's OpenStreetMap-derived scenery. The ground atlas has 3,957 × 2,508 pixels and about 2.4 MiB compressed. Acquisition-time shadows and unmasked image content such as parked vehicles and some tree crowns can remain visible. Building geometry, roof textures and façades come from the existing 3D models. The switch to colour-only does not supply new street-level façade detail.

[Geovekst project report and CC BY 4.0 terms](https://hoydedata.no/LaserServices/REST/DownloadPDF.ashx?projectId=6648) · [OpenStreetMap contributors and ODbL](https://www.openstreetmap.org/copyright)

## Reproduce

From the repository root, with the existing GIS environment and [marked disposable flight preview](../flight-preview/README.md) already installed:

```sh
AREA=experiments/molde-centrum-reconstruction/area-photogeometry
STAGE=/private/tmp/molde-centrum.aUPz8R
BUNDLE=/private/tmp/molde-ground-texture-bundle
.venv-terrain/bin/python "$AREA/ground-preview/prepare.py" "$AREA/extension/viewer/bundle" public/scenery/molde "$BUNDLE"
node "$AREA/ground-preview/install.mjs" "$STAGE" "$BUNDLE"
```

Serve the stage using `centrum-vite.config.mjs` on port 4209. The previous `photogeometry=1` parameter selects the ground texture on this stage for compatibility. Remove both survey parameters to use the ordinary scenery or pass `centrum=1&survey=1` for the earlier centre-only survey. Verify stable file hashes against [stable.sha256](../../survey-in-game/stable.sha256).

## Browser check

The expanded ground texture rendered in all three fixed views, including the low harbour view P02. This was a short 1280 × 720, DPR 1 check on Apple M5 / ANGLE Metal with one 3.4 s sample per view. There were no WebGL errors after the initial warm-up, which reported 1282 as in both earlier arms. The live webview reached the Free Flight briefing with the expanded texture active. The stable file hashes matched.

| View | Frame-gap p95, centre-only → expanded (ms) | CPU submission p95, centre-only → expanded (ms) |
| --- | ---: | ---: |
| P01 | 16.70 → 16.70 | 7.80 → 9.90 |
| P02 | 16.80 → 16.80 | 4.60 → 5.60 |
| P03 | 16.80 → 16.70 | 5.50 → 11.40 |

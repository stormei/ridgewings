# Molde waterfront in-flight preview

[Fly the Molde waterfront in Flightline](http://127.0.0.1:4208/?location=molde&aircraft=as33&centrum=1&survey=1&photogeometry=1&shoreblend=0).

The optional layer covers the same 2.34 km² from Molde centre through Moldegård to Roseby as the [standalone waterfront survey](../extension/README.md). A free flight without a saved launch plan starts over the fjord at 1,100 ft AGL, heading 285°. The visual layer activates at 150 m above the simulator terrain and returns to the existing scenery below 115 m. Within the rectangle, the survey replaces the displayed terrain, buildings, and vegetation while active. Ground elevation, flight physics, collision behavior, and water still use the existing simulator. The stable game and its asset files are checked separately from the disposable game.

The layer repacks Geovekst project 6648 RGB and NN2000 elevations acquired 26 August 2026 and uses the inherited OpenStreetMap coastline mask. The height grid is 651 × 401 at 3 m and the atlas is 3900 × 2400 at 0.5 m. Both are resampled representations of the existing survey. A 21 × 21 check against the Flightline projection finds a maximum 0.71 m approximation difference from using one affine transform. This measures reprojection difference only. The source contains acquisition-time shadows and stretches vertical surfaces. The preview has a visible coverage edge where the stock terrain and survey differ in texture and vegetation. No independent accuracy or performance qualification is implied by this integration.

[Geovekst project report and CC BY 4.0 terms](https://hoydedata.no/LaserServices/REST/DownloadPDF.ashx?projectId=6648) · [OpenStreetMap contributors and ODbL 1.0](https://www.openstreetmap.org/copyright)

## Reproduce

Use the marked disposable simulator from the [Molde in-game survey](../../survey-in-game/README.md). The installer checks the real path and the disposable marker. Run from the project root with the existing GIS virtual environment.

```sh
AREA=experiments/molde-centrum-reconstruction/area-photogeometry
STAGE=/private/tmp/molde-centrum.aUPz8R
.venv-terrain/bin/python "$AREA/flight-preview/pack.py" "$AREA/extension/viewer/bundle" "$STAGE/public/molde-flight-survey"
node "$AREA/flight-preview/install.mjs" "$STAGE"
```

Serve the disposable root on port 4208 using its `centrum-vite.config.mjs`. Open the link above. Remove `photogeometry=1` to load the original Molde city preview on the same server. For fixed camera comparison, use `experiments/aro-reconstruction-challenge/capture.mjs` with [cameras.json](cameras.json) and add `aroBaseline=1`. Compare the route with and without `photogeometry=1`. W00 is a warm-up of P01. P01 and P03 exercise the survey and P02 exercises stock scenery near the ground.

## In-flight verification

Apple M5 / ANGLE Metal, 1280 × 720 at DPR 1, one 3.4 s sample per view after warm-up. The windows below had no WebGL errors. Both arms recorded WebGL error 1282 during the unscored W00 startup warm-up. The normal Free Flight entry point was also exercised in the Codex webview and activated the survey successfully.

| View | Active layer | Frame-gap p95, stock → preview (ms) | CPU submission p95, stock → preview (ms) |
| --- | --- | ---: | ---: |
| P01 | Survey | 16.70 → 16.70 | 7.80 → 9.00 |
| P02 | Stock | 16.80 → 16.80 | 4.60 → 5.80 |
| P03 | Survey | 16.80 → 16.80 | 5.50 → 11.70 |

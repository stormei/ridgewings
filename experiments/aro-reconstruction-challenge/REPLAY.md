# Replay the Årø baseline

Run from the Flightline root. The captured snapshot includes local changes and untracked assets. Git HEAD alone does not recreate it. Verify original input SHA-256 values against [snapshot.json](evidence/snapshot.json) before using the result as the experiment control.

## Stage and serve

On macOS, the original run used APFS clone copies for the isolated Vite root. Select free loopback ports if these are already occupied. Chrome’s debugger and the Vite service should remain on loopback. Use a disposable Chrome profile.

```sh
aro_stage=$(mktemp -d /private/tmp/flightline-aro.XXXXXX)
cp -c ./*.{js,css,html,json} "$aro_stage/"
cp -cR aircraft instruments water river-data scenery-place-data public node_modules "$aro_stage/"
touch "$aro_stage/.aro-disposable"
node experiments/aro-reconstruction-challenge/instrument.mjs "$aro_stage"
python3 experiments/aro-reconstruction-challenge/snapshot.py "$aro_stage" /tmp/aro-replay-snapshot.json
cat > "$aro_stage/aro-vite.config.mjs" <<'VITE'
export default {
  server: { watch: null },
  optimizeDeps: { include: ['three','postprocessing','@takram/three-atmosphere','@takram/three-clouds','@0x62/jsbsim-wasm'] }
}
VITE
(cd "$aro_stage" && node node_modules/vite/bin/vite.js --config aro-vite.config.mjs --host 127.0.0.1 --port 4196 --strictPort)
```

Start Chrome separately. Use the same GPU backend for comparisons.

```sh
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
  --headless --no-first-run --no-default-browser-check \
  --remote-debugging-port=9334 --remote-debugging-address=127.0.0.1 \
  --user-data-dir=/private/tmp/aro-replay-chrome --window-size=1280,720 \
  --disable-background-timer-throttling about:blank
```

Use fresh output paths for a replay. The rehearsal reference directory on this machine is ignored by Git and outside the served root. Only a validator with the authority to see held-out evidence should run the combined reference commands.

```sh
aro_experiment=experiments/aro-reconstruction-challenge
aro_private=reference-only/aro-baseline-reserved
aro_audit=/private/tmp/aro-replay
mkdir -p "$aro_audit"
ARO_RAW_TERRAIN="$aro_audit/terrain-samples-private.json" node "$aro_experiment/capture.mjs" "$aro_experiment/cameras.json" "$aro_audit/fit"
node "$aro_experiment/buildings.mjs" "$aro_stage" "$aro_audit/geometry-private.json"
.venv-terrain/bin/python "$aro_experiment/measure.py" "$aro_audit/geometry-private.json" \
  "$aro_audit/terrain-samples-private.json" "$aro_private" \
  source-data/coastline/molde-wide-candidates.json "$aro_audit/geometry-fit.json" "$aro_private/cases.json"
node "$aro_experiment/summarize.mjs" "$aro_audit/fit/browser-baseline.json" "$aro_audit/performance-summary.json"
node --test tests/molde-airport.test.mjs tests/molde-urban.test.mjs tests/molde-terrain-detail.test.mjs tests/frame-benchmark.test.mjs
```

The fit capture waits for game readiness and settled terrain rings, adds one second of settling, then records three 4-second windows. The draw probes saw only the final submission in this run. Inspect their coverage before gating full-frame draws or triangles. Update warm-up and sample duration together for both arms when freezing the proposed production benchmark. Browser refresh pacing is part of the measured gap. Remote terrain can change. Pin successful external terrain responses in a legally cacheable replay for Phase 2 before comparing candidates. Baseline visual appearance can also vary with asynchronously populated scene layers. Use repeat residuals to establish tolerances.

To validate the *run configuration*, check that the C01–C08 bundles contain three valid windows each, the volume behind each camera target loaded, frame resources are reported, the route matches Molde, and the neutral panning capture reaches both sides of the airport. Stage only fit evidence and fit-only reference extracts for any tuning loop. Keep the reserved manifest, associated camera frames, whole rasters and unmasked dump outside that process.

## Source acquisition record

- DTM and DOM requests used the public Kartverket ImageServer `NHM_DTM_25832` and `NHM_DOM_25832` `exportImage` endpoints on `hoydedata.no`. Both used bbox `410380,6957430,412610,6959440`, bboxSR/imageSR 25832, 1115 × 1005, TIFF F32, no compression, no aspect adjustment, and raster function `None`. The returned GeoTIFF pixel-centre origin, dimensions and hashes are in the fit evidence and capture notes. © Kartverket, CC BY 4.0.
- The laser area query used WFS 2.0.0 `metadata_prosjekt:Prosjektavgrensning`, bbox in EPSG:25832 and output CRS EPSG:25832. The named query used a property filter for `*Romsdal*2026*` or `*Molde*2026*`. The Norge i bilder `POST /projects` queries requested metadata and geometries in EPSG:25832, once by AOI and once by exact names. Only metadata was retrieved for licensed ortho imagery. The local preserved responses in `reference-only/aro-baseline-sources/` replay the coverage computation.
- The authorized qualitative reference was Kjetil Eggen’s 2015 [Commons original](https://commons.wikimedia.org/wiki/File:Molde_lufthavn_%C3%85r%C3%B8.JPG), CC BY-SA 4.0. The original stays in the local source directory.

```sh
.venv-terrain/bin/python experiments/aro-reconstruction-challenge/source-coverage.py \
  reference-only/aro-baseline-sources /tmp/aro-replay-coverage.json
```

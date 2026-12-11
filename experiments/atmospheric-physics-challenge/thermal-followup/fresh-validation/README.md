# Reproduce the optimized thermal engine checks

Stable is `8e87adfa0e40ea8f19263be15b5144ededce44d5`. The tested engine is `689a5041b4934694a575d71526b211f2be1b863b`, from the [optimization bundle](../release-checks/optimization.bundle). Keep the simulator checkouts, benchmark copies and observed data in isolated paths. Node 22.23.5 and the package lock's JSBSim WASM were used.

## Matched browser and CPU profiling

Start with the [existing matched test method](../../validation/README.md). Substitute the optimized `soaring-weather.js` and `convective-boundary-layer.js`, and apply the optimized `game.js` water-mask change from the [sampling patch](../release-checks/sampling-performance.patch). Do not substitute the full game file because the fixture has the benchmark alignment already applied. Use ports 4336 and 4337 and keep the browser foregrounded with `caffeinate -di` for the duration. Each of the two diagnostic modes requires five eligible pairs.

```sh
tar -xzf browser-raw.tar.gz -C "$replay"
python3 ../../validation/score-browser.py "$replay"
```

Run `python3 prepare-profiler.py "$scratch"` against the match fixtures to create two separate attribution fixtures. Launch the same Vite configuration on ports 4346 and 4347. Start the same browser URL on port 4346 at step 0 with `perf=1&weatherperf=1` added. Those flights instrument terrain lookup, weather, scene and rendering work. They are excluded from gate scoring.

## Observation replays

[Field method](field-method.md), [June campaign method](campaign-method.md), [corrected July method](july-method.md) and [August method](august/method.md) specify exact scoring and selection rules. Download the cited inputs directly from their repositories under the relevant use terms. Keep their mapped paths and preserve the hashes in the freeze manifests. The scripts can be called as follows with the appropriate sealed input directory, using Python with netCDF4 and NumPy:

```sh
python3 campaign.py "$sealed_june" "$stable_checkout" "$optimized_checkout" --coverage-only
python3 campaign.py "$sealed_june" "$stable_checkout" "$optimized_checkout"
python3 july.py "$sealed_july" "$stable_checkout" "$optimized_checkout" --coverage-only
python3 august/evaluate.py "$sealed_august" "$stable_checkout" "$optimized_checkout" --coverage-only
```

Per-date classifications and flux quality determine eligibility. Run the test case against the unchanged simulator imports only after qualifying it and freezing the candidate. Repeating the same score verifies reproducibility and supplies no fresh independent evidence for subsequent parameter selection.

## Development

```sh
node circling.mjs "$stable_checkout"
node circling.mjs "$optimized_checkout"
node moist-plume.mjs "$optimized_checkout"
python3 report.py
```

[Development method](development-method.md) records the synthetic inputs and limitations. Use the existing [77-test regression command](../../execution/README.md) in the isolated checkout. It includes atmosphere and AS 33 checks.

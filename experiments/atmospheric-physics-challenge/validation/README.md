# Candidate 22a8f3c validation

Read the [standalone report](index.html). The tested simulator candidate is the original frozen isolated Git revision. This follow-up changes neither the stable simulator nor the candidate’s atmosphere. Two copies used the same local data and dependencies. The matched browser harness changes only benchmark preparation and telemetry labeling.

## Browser replay

The original Bjorli scene did not become ready because the local parked Eurofox asset was missing. The [Starmoen amendment](browser-amendment.json) was recorded before the first frame was scored. A Starmoen pilot pair completed with an 11.27 m opening position difference and was excluded under the original eligibility rule. The [start-alignment amendment](browser-start-alignment.json) fixes that benchmark setup issue by keeping the departure pose unchanged while warming rendering. Normal physics begins at the measurement window. The acceptance statistic and threshold are unchanged.

From Flightline root, create throwaway copies using the retained Git bundle:

```sh
validation="$PWD/experiments/atmospheric-physics-challenge/validation"
scratch=$(mktemp -d)
python3 "$validation/prepare-browser.py" "$scratch"
```

Start Vite in separate terminals:

```sh
cd "$scratch/baseline"
node node_modules/vite/bin/vite.js --config local.config.mjs --host 127.0.0.1 --port 4316 --strictPort
```

```sh
cd "$scratch/candidate"
node node_modules/vite/bin/vite.js --config local.config.mjs --host 127.0.0.1 --port 4317 --strictPort
```

Open the [matched benchmark sequence](http://127.0.0.1:4316/?location=starmoen&aircraft=as33&flighttest=1&autotest=1&test1080=1&benchdiag=off&benchstep=0&benchphase=matched) in one foreground browser tab. It proceeds automatically after each native result is saved. The scorer enforces the frozen sample completeness, rendering, focus, airborne and start-position constraints:

```sh
python3 "$validation/score-browser.py" "$scratch" > /tmp/flightline-browser-results.json
```

Current user and ambient hardware activity can change timings. No GPU timestamp or true display presentation timestamps are inferred from the browser's native animation loop.

## Observation replay

The [frozen protocol](observations-protocol.json) identifies the source releases, candidate, coordinates, comparability limits and outcome thresholds. It was hashed before either modeled observational result was produced. The paper and dataset metadata were available before the freeze. The first DTU lines, used to identify column formatting, were also visible. Model inputs and scoring selection were not fitted to the observed or modeled values.

Use the NOAA repository PDF and the two original DTU ZIP archives in the download directory. The scorer verifies every SHA-256 against the frozen protocol before sampling. DTU requested the citation to Bechmann et al., *The Bolund Experiment: Overview and Background*, Risø-R-1658(EN), and provides the measurement and terrain downloads from its public benchmark page. The source archives are linked, with derived result values stored locally. [DTU archive](https://www.bolund.vindenergi.dtu.dk/blind_comparison) · [NOAA PDF](https://repository.library.noaa.gov/view/noaa/20598/noaa_20598_DS1.pdf)

```sh
node "$validation/score-observations.mjs" "$scratch/candidate" "$scratch/baseline" "$scratch/data" > /tmp/flightline-observations.json
```

Expected file names are `berg-2017.pdf`, `bolund_measurements.zip` and `bolund_orography.zip`. This check uses an observationally constrained shape test and a single directional stress case. A future candidate must use newly reserved field cases after this exposure.

To rebuild the report from the archived outputs:

```sh
python3 "$validation/report.py"
```

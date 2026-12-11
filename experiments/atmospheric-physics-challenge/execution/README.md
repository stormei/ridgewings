# Atmospheric physics challenge execution

Open [the standalone report](index.html). It records the approved verification stage, two rejected iterations, one accepted isolated candidate, and the two reserved synthetic cases. The retained code is in [the isolated Git bundle](flightline-atmosphere.bundle) and the [runtime-only patch](candidate-03.patch). Nothing was merged into the simulator.

## Reproduce in a new directory

From the Flightline root with Node 22.23.5 and the existing lockfile dependencies:

```sh
flightline_root="$PWD"
evidence="$flightline_root/experiments/atmospheric-physics-challenge/execution/evidence"
bundle="$flightline_root/experiments/atmospheric-physics-challenge/execution/flightline-atmosphere.bundle"
scratch=$(mktemp -d)
git clone "$bundle" "$scratch/model"
git -C "$scratch/model" switch --detach atmospheric-candidate-03
ln -s "$flightline_root/node_modules" "$scratch/model/node_modules"
cp -R "$flightline_root/public/audio" "$scratch/model/public/audio"
gzip -dc "$evidence/baseline/measurements.json.gz" > "$scratch/baseline.json"

cd "$scratch/model"
node experiments/atmospheric-physics-challenge/lab.mjs > "$scratch/candidate.json"
node experiments/atmospheric-physics-challenge/verification/evaluate.mjs "$scratch/candidate.json" "$scratch/baseline.json" > "$scratch/scoring.json"
node --test tests/{soaring-weather,atmosphere-profile,thermal-core,thermal-parcels,terrain-airflow,thermal-cloud-field,ridge-clouds,ridge-cloud-worker,first-thermal,advanced-thermalling,showcase-shared-thermal,showcase-flight-dynamics,as33-flight,as33me-flight,ls8-flight-suite,arcus-flight}.test.mjs
```

The strong cross-engine check calls the macOS system JavaScriptCore shell plus Node. The audio files are used by the existing recording-availability test. The lab loads the lockfile's WASM binary, and the two AS 33 variants use the same unchanged aircraft sources.

For five warmed paired measurements, unpack the instrumented baseline commit and run the paired timing script from the candidate checkout:

```sh
mkdir "$scratch/paired-baseline"
git archive ad655c4c6b17d0b3af78fa3f8084fffdef74fe47 | tar -xf - -C "$scratch/paired-baseline"
node experiments/atmospheric-physics-challenge/verification/paired.mjs "$scratch/paired-baseline" > "$scratch/paired.json"
```

The already-opened holdout can be reproduced into a fresh output file. Treat it as exposed data for any future experiment:

```sh
node experiments/atmospheric-physics-challenge/verification/validate.mjs "$evidence/selection.json" "$evidence/reserved-input.json" "$scratch/holdout.json"
```

The evidence contains the primary runs and status logs, including the failed iteration. The chronological metrics are under `evidence/iter01` through `evidence/iter03`. `evidence/summary.json` gives wall and CPU time, and `evidence/CHECKSUMS` records the delivered files' SHA-256 values. To regenerate the HTML, invoke `python3 experiments/atmospheric-physics-challenge/execution/render.py` from the stable Flightline root.

## Limits

The project verified an attached-flow reference model, a software interface, and deterministic simulation effects. Wind fields are runtime-shared in the candidate. The baseline still-air aircraft response is exact in the lab. Browser flight frame-time, streamed terrain performance, and real-weather observational validation remain pending before any promotion.

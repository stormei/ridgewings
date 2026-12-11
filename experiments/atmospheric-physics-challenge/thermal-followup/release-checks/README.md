# Reproduce the thermal release checks

The report compares experimental stable revision `8e87adfa0e40ea8f19263be15b5144ededce44d5` and frozen candidate `bd530b90ae378331c4ec869aa4d0be3509491500`. Use isolated checkouts and Node 22.23.5. The [previous experiment instructions](../approved-run/README.md) describe the stable and candidate bundles and provide the original field inputs and provenance.

## Browser measurements

Follow the [frozen browser method](browser-method.md) and the [matched flight replay](../../validation/README.md). Prepare the original stable browser fixture for both variants. In the candidate fixture only, substitute `soaring-weather.js` and add `convective-boundary-layer.js` from the exact frozen revision. Use the five matched pairs in each mode, the unchanged scoring script, and macOS idle and display sleep assertions during capture. The retained raw archive contains the input for rescoring.

```sh
mkdir -p "$replay"
tar -xzf browser-raw.tar.gz -C "$replay"
python3 ../../validation/score-browser.py "$replay"
```

## Shallow-cumulus sensitivity

The [method](shallow-method.md) describes how the alternative forcing was frozen and how it relates to the original inconclusive case. Preserve the directory structure and filenames recorded in the manifests. Fetch the original data from their publishers under the stated data-use terms. Keep target data outside the simulator and source control. The evaluator checks file content hashes and candidate and baseline revisions before reading field variables.

```sh
python3 shallow-validation.py "$sealed_inputs" "$stable_checkout" "$frozen_checkout"
```

Use a Python environment with NumPy and netCDF4. The evaluator writes one replay configuration into the sealed input directory. The program uses that configuration with the browser's weather implementation and the fixed seeds listed in `field-model.mjs`.

After scoring, run `python3 audit-cloud-base.py "$sealed_inputs"` to reproduce the diagnostic classification audit. It uses the generated replay configuration and leaves the frozen scores intact. The published source defines Cloudnet class 4 as ice particles.

## Sampling optimization

Recover the sampling optimization in a third isolated checkout from `optimization.bundle` and use the exact revision in `optimization-revision.txt`. The baseline for this comparison is the frozen thermal candidate.

```sh
node measure-sampling.mjs "$frozen_checkout" "$optimized_checkout"
```

The headless fixture counts terrain elevation reads, compares wind values exactly before accepting timing measurements, and alternates checkout order across five pairs for each weather preset. Its elapsed time includes fixture setup, thirty-one warming samples and the 1,056-point field sample. Browser scoring uses its own separate fixed protocol.

The isolation fixture build used Vite with `resolve.preserveSymlinks` enabled for linked aircraft directories and `build.copyPublicDir` disabled. The logs retain the two setup failures and the successful full entry-point bundle check.

# Reproduce the approved thermal follow-up

Open [the standalone engineering report](index.html). The approved protocol is preserved verbatim in [approved-protocol.md](approved-protocol.md). [selection.json](selection.json) freezes the candidate revision and evaluator. [CHECKSUMS](CHECKSUMS) fingerprints the delivered evidence.

## Code and tests

The bundle holds the selected branch with all three iterations and their stable ancestor. To reconstruct either model, use Node 22.23.5 and the existing Flightline lockfile dependencies. Work in scratch directories.

```sh
flightline="$PWD"
run="$flightline/experiments/atmospheric-physics-challenge/thermal-followup/approved-run"
scratch=$(mktemp -d)
git clone "$run/candidate.bundle" "$scratch/candidate"
git clone "$run/candidate.bundle" "$scratch/stable"
git -C "$scratch/stable" switch --detach 8e87adfa0e40ea8f19263be15b5144ededce44d5
for variant in stable candidate; do
  ln -s "$flightline/node_modules" "$scratch/$variant/node_modules"
  ln -s "$flightline/public/audio" "$scratch/$variant/public/audio"
  mkdir "$scratch/$variant/reports"
done
node "$run/development.mjs" "$scratch/stable"
node "$run/development.mjs" "$scratch/candidate"
node "$run/analytic.mjs" "$scratch/candidate"
node "$run/measure-circling.mjs" "$scratch/candidate"
```

For atmospheric and aircraft regressions, run the existing 16-file command in the [execution reproduction notes](../../execution/README.md). The browser uses JSBSim WASM via the lockfile. The candidate modifies two thermal modules. The native aircraft model and mechanical ridge flow remain the stable versions.

## Reserved files and forcing

Use the exact contents listed in the three `sealed-*.sha256` manifests. The field evaluator verifies their hashes and both runtime revisions before decoding values.

- The Falkenberg DL146 L2 daily files are dated 20210614 and 20210627, release v00. Stage downloads directly from the [University of Hamburg catalog](https://icdc.cen.uni-hamburg.de/thredds/catalog/ftpthredds/samd/data/dlidST/00/any/l2/fval/fmi/2021/catalog.html). Reuse follows the FESSTVaL and SAMD policies as applied to the specific dataset. Only derived results and checksums are included here.
- Stage the whole surface-flux and June operational sonde archives from their repositories. Extract the two dated 10-minute flux files and the 10:45 and 16:45 UTC sonde profiles for both dates under `forcing/`. Preserve their basenames. [Surface fluxes](https://www.fdr.uni-hamburg.de/record/11980) · [Radiosondes](https://www.fdr.uni-hamburg.de/record/10279)
- Stage the two exact ACTRIS Cloudnet classification files. These provide independent cloud-base and precipitation flags at Lindenberg, about 5 km from the Falkenberg lidar. Cloud bases are converted from mean sea level to the Falkenberg ground datum. [14 June classification](https://cloudnet.fmi.fi/file/cbed4263-70b3-45c6-93c4-f77a96704d5c) · [27 June classification](https://cloudnet.fmi.fi/file/d3c145e8-98d7-41d2-9f44-9d60d935436c)
- The quality audit checked time coordinates, published flags and NetCDF schema before selection. It left the measured lidar profiles unopened. A valid surface forcing window requires three good 10-minute sensible and latent intervals. This excludes incomplete forcing without estimating missing fluxes. The reported layer depth comes from sounding inputs, independently of the lidar variance being scored.

The evaluator uses Python 3.13 with netCDF4 1.7.4 and NumPy 2.4.0. In the completed experiment the reserved inputs are exposed only to the extent recorded in `field-results.json`. Replays are reproducibility checks. They cannot provide fresh holdout evidence for further tuning.

```sh
python "$run/field-validation.py" "$sealed_data_directory" "$scratch/stable" "$scratch/candidate"
python3 "$run/render.py"
```

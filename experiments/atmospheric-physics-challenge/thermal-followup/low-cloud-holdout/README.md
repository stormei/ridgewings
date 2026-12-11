# Reproduce the low-cloud holdout

The standalone [report](index.html) uses the [fixed method](method.md) and [freeze](freeze.json). The source order and archive links are recorded in [the prescreen](archive-screen.json). The original temperature and wind observations remain at their publishers.

Recover the two exact revisions from the [optimization bundle](../release-checks/optimization.bundle). Use Node 22.23.5 and Python with netCDF4 and NumPy. Place observations in a separate directory and preserve the relative paths listed by `inputSha256` in `freeze.json`.

- For each date in `archive-screen.json`, download its Cloudnet classification from the recorded URL and the Falkenberg L2 file `fval_fmi_dlidST00_l2_any_v00_YYYYMMDD.nc` from the [2021 vertical-stare catalog](https://icdc.cen.uni-hamburg.de/thredds/catalog/ftpthredds/samd/data/dlidST/00/any/l2/fval/fmi/2021/catalog.html).
- Extract the named daily `sups_rao_turb00_l2_any_v00_YYYYMMDD.nc` files from the [2.3 m flux archive](https://www.fdr.uni-hamburg.de/record/14516) and the named `sups_rao_sonde00_l1_any_v00_YYYYMMDDhhmmss.nc` files from the [monthly operational radiosonde archives](https://www.fdr.uni-hamburg.de/record/10279) into `forcing/`.
- Leave raw data out of source control. Follow the [SAMD data policy](https://www.geo.uni-hamburg.de/en/service/icdc/research/samd/about-samd/samd-data-policy.html) and the data publishers' stated terms. The evaluator verifies all staged data and exact code revisions.

```sh
python3 evaluate.py "$sealed" "$stable_checkout" "$candidate_checkout" --coverage-only
python3 observation-summary.py "$sealed" "$stable_checkout" "$candidate_checkout" > observed.json
python3 evaluate.py "$sealed" "$stable_checkout" "$candidate_checkout" > result.json
python3 report.py
```

The coverage run reports counts only. Repeating the score verifies reproducibility on the same day. The evaluator runs the untouched stable and candidate JavaScript engines against the same model input and observation operator. The selected day is a single correlated episode.

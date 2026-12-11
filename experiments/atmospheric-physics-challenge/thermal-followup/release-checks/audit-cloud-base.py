"""Inspect the scored Cloudnet variable without changing the frozen score."""
import json
from pathlib import Path
import sys

from netCDF4 import Dataset
import numpy as np

root = Path(sys.argv[1])
replay = json.loads((root / "sealed-shallow-model-input.json").read_text())
station_ground_m = 73
results = []
with Dataset(root / "20210627_lindenberg_classification.nc") as cloud:
    hours = np.asarray(cloud["time"][:])
    heights = np.asarray(cloud["height"][:])
    base = np.ma.asarray(cloud["cloud_base_height_amsl"][:], dtype=float).filled(np.nan)
    classification = np.ma.filled(cloud["target_classification"][:], -1)
    for window in replay["days"][0]["windows"]:
        end = window["endHour"]
        inversion = window["profile"]["inversion"]
        samples = np.flatnonzero((hours >= end - .5) & (hours < end)
                                 & (base >= station_ground_m) & (base <= 10000))
        indices = np.abs(heights[None, :] - base[samples, None]).argmin(axis=1)
        codes, numbers = np.unique(classification[samples, indices], return_counts=True)
        agl = base[samples] - station_ground_m
        valid_layer = (heights >= station_ground_m) & (heights <= station_ground_m + inversion)
        liquid = np.any(classification[samples, :][:, valid_layer] == 1, axis=1)
        results.append({
            "endHourUtc": end,
            "inversionM": inversion,
            "cloudBaseSamples": len(samples),
            "cloudBaseAglMinimumM": float(np.min(agl)),
            "cloudBaseAglMedianM": float(np.median(agl)),
            "cloudBaseAglMaximumM": float(np.max(agl)),
            "cloudBasesAtOrBelowInversion": int(np.count_nonzero(agl <= inversion)),
            "profilesWithLiquidClassBelowInversion": int(np.count_nonzero(liquid)),
            "classificationCountsAtNearestBaseBin": {int(k): int(n) for k, n in zip(codes, numbers)},
        })
print(json.dumps({"frozenScoreChanged": False, "diagnosticOnly": True, "windows": results}, indent=2))

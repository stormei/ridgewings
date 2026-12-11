"""Preserve observed July window statistics even if a simulator has no cloud bases."""
from contextlib import redirect_stdout
from io import StringIO
import json
from pathlib import Path
import runpy
import sys

import numpy as np

evaluator = Path(__file__).with_name("evaluate.py")
sys.argv = [str(evaluator), *sys.argv[1:4], "--coverage-only"]
with redirect_stdout(StringIO()):
    state = runpy.run_path(str(evaluator))
qualified = state["report"]["coverage"][-1]
if qualified["decision"] != "qualified":
    raise RuntimeError("No observation episode passed the frozen qualification")
actual = state["actual"]
clouds = np.concatenate([bases for _, _, bases in actual])
quartiles = np.quantile(clouds, [.25, .5, .75])
windows = [
    {"endHourUtc": end, "cloudBaseCount": len(bases), "medianM": float(np.median(bases))}
    for end, _, bases in actual
]
print(json.dumps({
    "date": qualified["date"],
    "windows": windows,
    "cloudBaseCount": len(clouds),
    "observedM": float(quartiles[1]),
    "spreadM": float(quartiles[2] - quartiles[0]),
}, indent=2))

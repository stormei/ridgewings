"""Reduce raw headless measurements without altering the regression gates."""
from pathlib import Path
from hashlib import sha256
import argparse
import gzip
import json

parser = argparse.ArgumentParser()
parser.add_argument("folder", type=Path)
folder = parser.parse_args().folder

def load(tag):
    path = folder / f"lab-{tag}.json.gz"
    with gzip.open(path, "rt") as data:
        return json.load(data)

reference = load("control")
same_keys = ["thermal", "thermalEnsemble", "parcelKernel", "ridge", "ridgeCloud",
             "distribution", "gust", "queryEffect", "stability"]
details = {}
for tag in ["control", "001", "002", "003"]:
    report = reference if tag == "control" else load(tag)
    coupling = report["jsbsim"]
    thermal = report["thermal"]
    slopes = report["ridge"]
    details[tag] = dict(
        revision=report["manifest"]["head"], runtime=report["manifest"]["runtime"],
        unchangedLabSections=[key for key in same_keys if report[key] == reference[key]],
        windPresetParity=[key for key, wind in report["wind"].items() if wind == reference["wind"][key]],
        jsbsimExactParity=coupling == reference["jsbsim"], jsbsimCases=len(coupling),
        maximumNedErrorMps=max(c["maxWindError"] for c in coupling),
        maximumExternalVerticalForceLbf=max(abs(row["externalBodyZLbs"]) for c in coupling for row in c["rows"]),
        jsbsimAs33Cases=[c["id"] for c in coupling if c["model"] == "as33"],
        terrainCases=len(slopes), gustCases=len(report["gust"]),
        thermalProfileCases=len(thermal),
        headlessLabTiming=[dict(id=row["id"], n=row["n"], p50Ms=row["p50Ms"], p95Ms=row["p95Ms"])
                           for row in report["timing"]],
        archiveSha256=sha256((folder / f"lab-{tag}.json.gz").read_bytes()).hexdigest())
print(json.dumps(details, indent=2))

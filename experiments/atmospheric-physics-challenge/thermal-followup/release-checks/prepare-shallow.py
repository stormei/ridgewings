"""Freeze a forcing sensitivity without opening lidar or cloud-base values."""
from hashlib import sha256
import json
from pathlib import Path
import sys

output = Path(__file__).resolve().parent
original = output.parent / "approved-run"
archive, product = map(Path, sys.argv[1:3])
source = (original / "field-validation.py").read_text()
previous = json.loads((original / "selection.json").read_text())
original_digest = previous["evaluationSha256"]["field-validation.py"]
assert sha256(source.encode()).hexdigest() == original_digest

def amend(before, after):
    global source
    assert source.count(before) == 1, before
    source = source.replace(before, after)

amend('selection = json.loads((out / "selection.json").read_text())',
      'selection = json.loads((out / "shallow-freeze.json").read_text())')
amend('"sealed-cloudnet.sha256"):', '"sealed-cloudnet.sha256", "eddy-input.sha256"):')
amend('with Dataset(forcing / f"sups_rao_oms_l2_turb_v00_{stamp}.nc") as flux, Dataset(',
      'with Dataset(forcing / f"sups_rao_turb00_l2_any_v00_{stamp}.nc") as flux, Dataset(')
amend('h_flags = np.ma.filled(flux["hfss_flag"][:], b"9")',
      'h_flags = np.ma.filled(flux["hfss_flag"][:], 0)')
amend('le_flags = np.ma.filled(flux["hfls_flag"][:], b"9")',
      'le_flags = np.ma.filled(flux["hfls_flag"][:], 0)')
amend('f.sum() != 3 or np.any(h_flags[f] != b"1") or np.any(le_flags[f] != b"1")',
      'f.sum() != 1 or np.any(h_flags[f] != 3) or np.any(le_flags[f] != 3)')
amend('for day in [prepare("20210614",False),prepare("20210627",True)]:',
      'for day in [prepare("20210627",True)]:')
amend('manifest_path = root / "sealed-model-input.json"',
      'manifest_path = root / "sealed-shallow-model-input.json"')
amend('out / "field-in-progress.json"', 'out / "shallow-progress.json"')
source_path = output / "shallow-validation.py"
source_path.write_text(source)
inputs = {"eddy-input.sha256": f"{sha256(product.read_bytes()).hexdigest()}  forcing/{product.name}\n",
          "eddy-archive.sha256": f"{sha256(archive.read_bytes()).hexdigest()}  {archive.name}\n"}
for name,data in inputs.items():
    (output/name).write_text(data)
manifests = ["sealed-lidar.sha256", "sealed-forcing.sha256", "sealed-cloudnet.sha256"]
for name in manifests:
    (output/name).write_bytes((original/name).read_bytes())
(output/"field-model.mjs").write_bytes((original/"field-model.mjs").read_bytes())
names = manifests + list(inputs) + ["shallow-validation.py","field-model.mjs","shallow-method.md","eddy-forcing-metadata.txt"]
frozen = {key:previous[key] for key in ("stable","candidate","frozenAtUtc")}
frozen["evaluationSha256"] = {name:sha256((output/name).read_bytes()).hexdigest() for name in names}
(output/"shallow-freeze.json").write_text(json.dumps(frozen,indent=2)+"\n")

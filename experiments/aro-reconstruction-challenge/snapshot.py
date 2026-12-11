"""Verify the isolated runtime copy against the working inputs and record hashes."""
import hashlib
import json
import subprocess
import sys
from pathlib import Path

root = Path.cwd()
stage = Path(sys.argv[1])
assert (stage/'.aro-disposable').is_file()


def sha256(path):
    digest = hashlib.sha256()
    with path.open('rb') as handle:
        for block in iter(lambda: handle.read(1024*1024), b''):
            digest.update(block)
    return digest.hexdigest()


paths = [p for p in stage.iterdir() if p.is_file() and (root/p.name).is_file()]
for subdir in ('public','aircraft','instruments','water','river-data','scenery-place-data'):
    paths.extend(p for p in (stage/subdir).rglob('*') if p.is_file())
files = {}
for copied in sorted(paths):
    relative = copied.relative_to(stage)
    original = sha256(root/relative)
    if original != sha256(copied) and str(relative) != 'game.js':
        raise ValueError('Staged source differs from baseline: '+str(relative))
    files[str(relative)] = original
result = {
    'head': subprocess.check_output(['git','rev-parse','HEAD'],text=True).strip(),
    'trackedDiffSha256': hashlib.sha256(subprocess.check_output(['git','diff','--binary','HEAD'])).hexdigest(),
    'node': subprocess.check_output(['node','--version'],text=True).strip(),
    'stagedInstrumentedGameSha256': sha256(stage/'game.js'),
    'inputFiles': len(files),
    'sha256': files,
}
Path(sys.argv[2]).write_text(json.dumps(result,indent=2)+'\n')

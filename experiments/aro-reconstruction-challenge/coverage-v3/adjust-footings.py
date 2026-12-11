"""Correct failed footing gaps using the opened-site renderer measurements."""
import json
import math
from pathlib import Path
import sys

source, contact, result = map(Path, sys.argv[1:])
data = json.loads(source.read_text())
gaps = json.loads(contact.read_text())
for roof in data['roofs']:
    gap = gaps[roof['label']]['maxGapM']
    extension = math.ceil((gap+.15)*100)/100 if gap>.25 else 0
    for point in roof['mesh']['vertices']:
        point[3] = round(point[3]-extension,3)
    roof['inferredFootingExtensionM'] = extension
    print(roof['label'], extension)
result.write_text(json.dumps(data,indent=2)+'\n')

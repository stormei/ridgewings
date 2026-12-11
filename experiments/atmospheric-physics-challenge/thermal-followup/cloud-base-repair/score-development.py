"""Score previously exposed cases using the frozen field observation reductions."""
import json
import math
import statistics
import sys
from pathlib import Path

replay_path, model_input_path, observations_path = map(Path, sys.argv[1:4])
replay, = json.loads(replay_path.read_text())
model_input = json.loads(model_input_path.read_text())
observed, = (s for s in json.loads(observations_path.read_text())["scores"] if s["date"] == replay["date"])
assert observed["endHours"] == [w["endHour"] for w in replay["windows"]]
indexes = [next(i for i, h in enumerate(model_input["levels"]) if math.isclose(z, h)) for z in observed["levels"]]
means = [statistics.mean(w["variance"][i] for w in replay["windows"]) for i in indexes]
assert len(means) == len(observed["observedProfile"])
error = math.sqrt(statistics.mean((m - o)**2 for m, o in zip(means, observed["observedProfile"])))
control = observed["candidate"]["error"]
result = dict(date=replay["date"], levels=observed["levels"], observedProfile=observed["observedProfile"],
              normalizedRmse=error, previousRmse=control, simulatedProfile=means,
              windPass=round(error, 3) <= round(control, 3))
if "cloudBase" in observed["candidate"]:
    reference = observed["candidate"]["cloudBase"]
    clouds = [cb for w in replay["windows"] for cb in w["clouds"]]
    median = statistics.median(clouds) if clouds else None
    bias = median - reference["observedM"] if clouds else None
    result.update(cloudBaseM=median, observedCloudBaseM=reference["observedM"], cloudBaseBiasM=bias,
                  cloudIqrM=reference["spreadM"], cloudSupplySamples=len(clouds),
                  cloudPass=bool(clouds) and abs(bias) <= reference["spreadM"],
                  windows=[dict(endHour=w["endHour"], cloudCount=len(w["clouds"]),
                                medianCloudBaseM=statistics.median(w["clouds"]) if w["clouds"] else None)
                           for w in replay["windows"]])
print(json.dumps(result, indent=2))

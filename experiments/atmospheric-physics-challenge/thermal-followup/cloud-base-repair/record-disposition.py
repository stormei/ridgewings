"""Record the experiment's disposition under the approved gates."""
from datetime import datetime, timezone
from pathlib import Path
import json

root = Path(__file__).resolve().parent

def read(name):
    return json.loads((root / name).read_text())

browser_score = read("browser-results.json")
browser_pass = not browser_score["failures"] and all(
    v["decision"] == "pass" and v["eligiblePairs"] == 5 for v in browser_score["modes"].values())
decisions = dict(status="", browser="", holdout="", analysis=[], variants={},
                 finishedUtc=datetime.now(timezone.utc).isoformat(), merged=False, humanInterventionsAfterApproval=0)
decisions["browser"] = f'The matched browser comparison {"passed" if browser_pass else "failed"} the frozen gate. macOS idle system and display assertions were active during the run.'
tags = ["001","002","003"]
browser_revision = read("browser-selection.json")["browserCandidate"]
revisions = dict(zip(tags, (root/"variants.txt").read_text().splitlines()))
selected, = (tag for tag in tags if revisions[tag] == browser_revision)
if browser_pass:
    field = read("held-out/result.json")
    cases = field["scores"]
    if not cases:
        decisions["status"] = "Browser pass. Fresh validation inconclusive."
        decisions["holdout"] = f'All {len(field["coverage"])} reserved episodes failed the frozen coverage screen. No eligible episode could be scored.'
        decision = "Holdout inconclusive"
    else:
        case, = cases
        wind_pass = (case["candidate"]["error"] < case["baseline"]["error"] and
                     case["candidate"]["error"] <= case["observedProfileSpreadRms"])
        cloud_pass = case.get("cloudDecision") == "pass"
        if wind_pass and cloud_pass:
            decision = "Accepted in isolation"
            decisions["status"] = "The isolated candidate passed the browser and fresh holdout gates."
        else:
            decision = "Rejected at holdout" if case.get("cloudDecision") != "inconclusive" else "Holdout inconclusive"
            decisions["status"] = "The isolated candidate did not pass the complete fresh holdout."
        date = datetime.strptime(case["date"], "%Y%m%d").strftime("%d %B %Y")
        cloud = case["candidate"].get("cloudBase")
        cloud_text = (f'The simulated median cloud base was {cloud["simulatedM"]:.1f} m versus {cloud["observedM"]:.1f} m observed. '
                      f'Absolute error was {cloud["errorM"]:.1f} m with an acceptance limit of {cloud["spreadM"]:.1f} m. '
                      if cloud else "The candidate produced no eligible cloud base estimate. ")
        decisions["holdout"] = (f'The first qualifying reserved date was {date}. It supplied {case["pairedWindows"]} paired windows and {case["commonLevels"]} common height levels. '
                                f'Normalized wind-variance RMSE was {case["candidate"]["error"]:.3f} for the candidate and {case["baseline"]["error"]:.3f} for stable. '
                                f'The observed RMS profile spread was {case["observedProfileSpreadRms"]:.3f}. {cloud_text}'
                                f'The wind gate {"passed" if wind_pass else "failed"}. Cloud gate result is {case.get("cloudDecision", "inconclusive")}.')
else:
    decision = "Browser gate failed"
    decisions["status"] = "The browser gate did not pass."
    decisions["holdout"] = "The reserved low-cloud files remained sealed. Scoring required a candidate that passed the browser gate."
for tag in tags:
    july = read(f"rate-{tag}-july-score.json")
    june = read(f"rate-{tag}-june-score.json")
    ok = july["windPass"] and june["windPass"] and july["cloudPass"]
    state = decision if tag == selected else ("Development pass, second by cloud error" if ok else "Rejected, no cloud supply")
    decisions["variants"][tag] = dict(revision=revisions[tag], developmentPass=ok, decision=state)
decisions["analysis"] = [
    "The 0.001 and 0.002 m⁻¹ settings reproduced the starting wind-variance RMSE in both development episodes. The 0.001 m⁻¹ setting ranked first by the smaller absolute July cloud-base error. It lost cloud supply in one of the six modeled July windows, and yielded only five eligible modeled cloud samples in the preceding window. The cloud-height gate uses the pooled median across modeled samples.",
    "The 0.003 m⁻¹ setting exhausted ascent before reaching condensation in all six July column diagnostics at the previously measured median stored heat. Its full runtime replay yielded zero eligible cloud samples. A stronger constant entrainment coefficient can therefore meet the wind-variance threshold while removing the low clouds."
]
(root / "disposition.json").write_text(json.dumps(decisions,indent=2)+"\n")

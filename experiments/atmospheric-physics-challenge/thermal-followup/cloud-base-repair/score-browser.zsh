#!/bin/zsh
set -eu
artifacts=$1
fixture=$2
validation="${artifacts:h:h}/validation"
shasum -a 256 -c "$artifacts/browser-gates.sha256" > "$artifacts/browser-gates-verify.log"
(
 cd "$fixture"
 shasum -a 256 -c "$artifacts/browser-inputs.sha256"
 tar -czf "$artifacts/browser-raw.tar.gz" {baseline,candidate}/reports/native-flight
) > "$artifacts/browser-fixture-verify.log"
python3 "$validation/score-browser.py" "$fixture" > "$artifacts/browser-results.json"
date -u +%FT%TZ > "$artifacts/browser-ended-utc.txt"

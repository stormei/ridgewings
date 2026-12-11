#!/bin/zsh
set -eu
artifacts=$1
checkout=$2
tag=$3
eval_root=${artifacts:h}
july="$(cat /private/tmp/flightline-low-cloud-path)/sealed/sealed-20210710-model-input.json"
june="$(cat /private/tmp/flightline-thermal-fresh-path)/sealed-campaign/sealed-20210603-model-input.json"
for date in July June; do
 if [[ $date == July ]]; then
  input=$july
  targets="$eval_root/low-cloud-holdout/result.json"
 else
  input=$june
  targets="$eval_root/fresh-validation/campaign-result.json"
 fi
 output="$artifacts/$tag-${date:l}"
 /usr/bin/time -p node "$eval_root/low-cloud-holdout/field-model.mjs" "$checkout" "$input" > "$output.json" 2> "$output.time"
 python3 "$artifacts/score-development.py" "$output.json" "$input" "$targets" > "$output-score.json"
 printf '%s %s complete\n' "$tag" "$date"
done

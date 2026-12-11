#!/bin/zsh
set -eu
fixture=$1
checkout=$2
destination=$3
files=(atmosphere-profile.js imported-moist-plume.js soaring-weather.js thermal-parcels.js)
for file in $files; do
 cp "$checkout/$file" "$fixture/candidate/$file"
done
(
 cd "$fixture"
 shasum -a 256 {baseline,candidate}/{index.html,game.js,local.config.mjs,flight-benchmark-server.js,atmosphere-profile.js,soaring-weather.js,thermal-parcels.js} candidate/imported-moist-plume.js candidate/convective-boundary-layer.js
) > "$destination"

#!/bin/sh
set -eu
d=experiments/ridgewings-lx-map
export LX_OUTPUT="$PWD/tmp/lx-soar/${1:?candidate}"
mkdir -p "$LX_OUTPUT"
date -u >"$LX_OUTPUT/start"
node "$d/stage.mjs"
cp -R "$d" "$LX_OUTPUT/source"
shasum -a 256 "$d"/*.mjs "$d"/*.html "$d"/*.cjs >"$LX_OUTPUT/files.sha"
node --test "$d"/*.test.mjs tests/bjorli-dtm1.test.mjs >"$LX_OUTPUT/unit.log"
shasum -a 256 -c tmp/lx9070/frozen.txt tmp/lx9070/extra.txt >"$LX_OUTPUT/protected.log"
sh tmp/lx-run/lab/regress.sh >"$LX_OUTPUT/regression.log"
(cd tmp/lx-maps/site && node node_modules/vite/bin/vite.js build) >"$LX_OUTPUT/build.log" 2>&1
date -u >"$LX_OUTPUT/finished"

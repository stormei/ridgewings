#!/bin/sh
set -eu
d=experiments/ridgewings-lx-map
case "$1" in n1|n2|n3) ;; *) exit 2;; esac
root="$PWD/tmp/lx-nav"
export LX_OUTPUT="$root/$1"
mkdir "$LX_OUTPUT"
date -u >"$LX_OUTPUT/start"
cp tmp/lx-soar/tracks.json "$root/"
node "$d/stage.mjs"
node "$d/panel-stage.mjs"
node "$d/mouse-stage.mjs"
cp -R "$d" "$LX_OUTPUT/source"
shasum -a 256 "$d"/*.mjs "$d"/*.html "$d"/*.cjs "$d"/*.sh tmp/lx-maps/site/aircraft/as33-me/view.html tmp/lx-maps/site/aircraft/as33-me/AS33-Me-cockpit-fit.glb tmp/lx-maps/site/aircraft/as33/avionics.js >"$LX_OUTPUT/files.sha"
shasum -a 256 -c tmp/lx9070/frozen.txt tmp/lx9070/extra.txt >"$LX_OUTPUT/protected.log"
# Omit three supplemental stills while retaining their behavioural assertions.
sed -e 's@../../tmp/lx-final@../../lx-final@' -e "s/await capture('stats');//" -e "s/await capture('near');//" -e "s/await capture('position');//" "$d/check.cjs" >"$LX_OUTPUT/check.cjs"
sed -i.before -e '/report.task=await state()/a\
  await require("./source/nav-probe.cjs")(page,capture,out);
' -e "s/const capture=async name=>{/const capture=async name=>{if(['data','glide','arrival','inside','es','left','right','viewer','live-data'].includes(name))return;/" "$LX_OUTPUT/check.cjs"
probe(){
 name=$1
 shift
 status=0
 /usr/bin/time -p "$@" >"$LX_OUTPUT/$name.log" 2>&1 || status=$?
 echo "$name $status" >>"$LX_OUTPUT/status"
}
probe unit node --test "$d"/*.test.mjs tests/bjorli-dtm1.test.mjs
probe regression sh tmp/lx-run/lab/regress.sh &
job=$!
sed -e "s/#topKeys/#bottomKeys/g" -e 's/key(2)/key(3)/g' "$d/controls.cjs" >"$LX_OUTPUT/controls.cjs"
sed -i.orig '/assert.equal(errors.length,0);/a\
 await require("./source/mouse-probe.cjs")(page,out);
' "$LX_OUTPUT/check.cjs"
probe controls node "$LX_OUTPUT/controls.cjs"
probe browser node "$LX_OUTPUT/check.cjs" --live
probe hw node "$d/hardware.cjs"
wait "$job"
(probe build sh -c 'cd tmp/lx-maps/site && node node_modules/vite/bin/vite.js build')
probe cadence node "$d/cadence.cjs"
probe comparison node "$d/panel-view.cjs"
date -u >"$LX_OUTPUT/end"
cat "$LX_OUTPUT/status"

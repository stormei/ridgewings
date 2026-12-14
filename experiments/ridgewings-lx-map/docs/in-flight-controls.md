# RidgeWings · LX9070 mouse operation

The isolated Bjorli lab uses the English portrait LX9070 Gen 4 non-touch target. [LXNAV 9.55 revision 64](https://gliding.lxnav.com/wp-content/uploads/manuals/lx90xx-80xxUserManualEnglishVer955rev64.pdf#page=186) pp. 30, 35, 37, 184–188 and 198 describe knob roles, key reveal, power, navigation menus, MacCready and pan. The navigation keys follow the illustrated layout on p. 186. This is a simulation of a subset of that configuration. Only original artwork and locally licensed map data appear in the instrument.

## Flying with a mouse

1. Open Live flight. Click a physical key on the bezel. For larger targets, click the LCD or the LX9070 button in the lower right. Escape closes the enlarged view. The aircraft continues flying.
2. The first key press reveals actions. The next press selects an action. The labels expire after five seconds of simulator time. The top right key cycles MORE. The second bank includes PAN and OFF. Confirm or cancel the OFF prompt. Holding the power key for four seconds and releasing it also switches off the instrument. A short power press starts it again with the bus powered.
3. The top knobs are volume and mode. The bottom knobs are zoom and page. Scroll, or click for a positive step and Shift-click for a negative step. The click shortcuts and magnifier are RidgeWings mouse aids.
4. From APT press the third lower key twice for MC/BAL. Adjust with PAGE. CLOSE at lower left saves the values. Ten seconds of inactivity also saves. The bottom right cycles BAL, BUGS and MC. EMPTY or CLEAN resets that field. A suggested MC is offered when a climb average exists.
5. The other lower keys open MAP, WIND and SELECT when available. MAP offers north, track and goal up. WIND shows estimated wind and sampled height bands. SELECT uses PAGE and OK or CANCEL. In PAN, MODE and PAGE move the blue cross, ZOOM changes scale, INFO changes the readout and CLOSE returns to flight.

## Limits

The second attempt raises the isolated Me pilot eye by 40 mm to see the lower keys above the stick. No obstacle is ignored by the new code. The stable view and inspection camera are untouched. Buttons can still be hidden by cockpit parts at other viewing angles. The enlarged panel shares the instrument and works independently of knob animation.

Ballast is an instrument-only water estimate. The simulator polar is scaled by the square root of the mass ratio. Bug degradation reduces glide ratio and scales speed by half the percentage. The limits of 0–100 L and 0–30% and the stepping are local UI assumptions. The estimator never writes aircraft physics. No tank model, water dump, radio bridge, FLARM traffic, pilot event recorder or manufacturer database. Unsupported navigation buttons display Unavailable. Practice airspace is synthetic. Pan provides local position, nearest point and practice zone information only. No pan GOTO. No claim of complete firmware or pilot validation.

## Reproduction

With the local C3 archive and prepared flight fixtures described in the lab README, run from the repository root

```sh
d=experiments/ridgewings-lx-map
node "$d/stage.mjs"
node "$d/panel-stage.mjs"
node "$d/mouse-stage.mjs"
(cd tmp/lx-maps/site && node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4198 --strictPort)
```

The three staging commands replace only the disposable site. Omit mouse-stage.mjs to restore the previous software installation. Historical probes require the matching archived script versions in a separate scratch checkout with Chrome, Playwright and sharp. Use `sh experiments/ridgewings-lx-map/mouse-run.sh m2` in a fresh output area. It refuses to overwrite an attempt. The live probe projects the actual mesh centres, clicks using browser mouse events and records the navigation state. No direct control commands are injected by the live probe. The bench test uses the new lower row positions with the original numerical expectations. Generate the standalone report from both archives with `node experiments/ridgewings-lx-map/mouse-report.mjs`.

## Development decision

M1 rejected. M2 retained for isolated evaluation. All 19 live checkpoints passed from tick 316 to 1504. MC changed from 1.0 to 1.1 with the physical keys, then to 1.2 with the magnified controls. The live checks included PAN, menu selection, cancellation of power-off and returning to APT. A unit test exercised the hold command, without measuring a four-second physical press. The 27 unit checks, 77 shared regressions, 17 display comparisons and Vite build passed. The fixed-view difference was 30 pixels outside the LCD. Fixed and moving viewer windows reached 16.8 ms p95 in this run. Earlier moving measurements varied up to 50 ms. No paired game performance qualification, real hardware comparison or reserved evaluation.

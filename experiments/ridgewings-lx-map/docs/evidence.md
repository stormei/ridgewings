# RidgeWings · airport navigation

The [LX90xx / 80xx English manual, version 9.55 revision 64](https://gliding.lxnav.com/wp-content/uploads/manuals/lx90xx-80xxUserManualEnglishVer955rev64.pdf#page=162) is a family reference. Actual pilot page layouts vary.

| Reference | Implemented | Limit |
|---|---|---|
| pp. 67–68 | Three colour schemes, shadows, offset and width-based range | Original colours, stepped auto-fit policy |
| pp. 162–163 | Target, GPS, turn cue, track, goal, scale and six instrument fields | Thermal, wind, reqE and arrival prediction unavailable |
| §7.5.2 | Extra row with netto, track, ground speed, AGL and a placeholder for optimised distance | Simulator netto is supplied only in live flight. Live AGL uses simulator ground. Synthetic AGL uses the local grid. |
| §7.5.3 | Side view with 401 points over the direct local route, grey glide trace when available | Samples can miss obstacles. No safety margin or MC prediction. No profile below 1 m range. |

The displayed E uses 180 consecutive one-second ground segments divided by positive MSL loss while airborne. Missing samples or nonpositive loss suppress the estimate. This is an independent algorithm. The replay uses east −18 m/s, north −10 m/s and sink 0.6 m/s, crossing Bjorli at 210 seconds. A full window gives E ≈ 34.3. The short live test does not validate a three-minute flight.

The 16 km square DTM10 grid blends the 2 km square DTM1 near ENLB. Stripes show absent data. The height offset changes the colours only. Terrain is generated in the map renderer, with no atmospheric or aircraft edits. The first three APT pages cycle. Other pages, exact product layout, the physical Shift-wheel reversal and the earlier failed validation gates remain open. No acceptance decision has changed.

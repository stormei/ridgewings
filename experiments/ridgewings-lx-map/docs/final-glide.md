# AS 33 Me · Bjorli final glide

This isolated RidgeWings navigation experiment supersedes the earlier missing arrival fields described in evidence.md. All numbers are simulation outputs. [LX90xx / 80xx 9.55 rev 64](https://gliding.lxnav.com/wp-content/uploads/manuals/lx90xx-80xxUserManualEnglishVer955rev64.pdf#page=40) pp. 40, 163–164 and 209 describe the reserve, MC offset, profile and signed glide symbol. The algorithm, palette and interaction shortcuts are independent approximations.

## Test definition

Reproduce the instrument at 90 seconds, 2,160 m east and 1,200 m north of ENLB, 1,396 m MSL. Airport datum 583 m. The default 100 m reserve comes from N4. Safety MC equals MC. The bench assumes calm air unless a wind case is selected. Live flight uses current horizontal simulator wind held constant, with a density correction relative to approximately 1.070 kg/m³. No climb, turn, acceleration, pilot delay, vertical air, ballast, dirty wings, gear, deployed drive or brake penalty is modelled. The 40 kt bench state is slower than the selected speed. This prediction starts after establishing the selected trim at the stated altitude, not after a simulated dive. The 210 km/h upper test point is a search boundary, not a speed limitation.

The variant adapter runs electricAirframe and withTowHook on the existing XML. The repository's 120 Hz steady trim runner provides 121 measured knots at 495 kg. The flap change speeds use square-root mass scaling of the Es schedule, an assumption. The independent solver accepts any table with CAS, horizontal speed and sink. Along-track ground speed equals the wind component along the route plus the remaining horizontal airspeed after cancelling crosswind. Minimise (sink + MC) / ground speed. Compute actual loss from sink alone. Altitude margin subtracts field elevation and reserve. The chevrons round the difference between available and required glide ratios and cap at six. Invalid progress suppresses a solution.

Terrain checks sample the direct segment at up to 1 m spacing for distances up to 20 km. Missing data prevents a clear verdict. The chart uses a separate 401-point display trace. The 10 m grid and 1 m local patch cannot guarantee obstacle clearance. Flight checks independently integrate JSBSim velocity to the perpendicular goal line and sample the resulting path at 10 Hz including the crossing. The wind tests are analytical simulations. Neither the wind cases nor the live cockpit startup are flown end to end.

## Traceability

N10 and N11 use the frozen 6 km analytic case, signed loss, ratio and reserve tests. N12 uses p. 209 sign and chevrons. N13 exercises MC confirmation. N16 checks every knot and midpoint. N17 compares against 27 fine scans. Missing coverage and a synthetic blocking ridge test positive arrival with an obstructed path. No new mechanical work, aircraft modifications or holdout execution. Earlier C3 rejection and cross-aircraft validation limits remain in force.

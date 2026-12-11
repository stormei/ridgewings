# Årø C04 CPU recovery

The previous full retest met the visible frame interval and draw budgets, but C04 measured 5.80 ms CPU-submission p95 against the approved 5.635 ms cap. The C04 follow-up put most of the CPU submission time inside the render call. The new trial keeps the regularized roof geometry and changes shadow submission inside the disposable fixed-camera scene. [Prior retest and diagnosis](../stability/README.md).

## Candidate change

The fixed-camera renderer reuses the BasicShadowMap on the scenery pass when the tracked shadow inputs match the preceding render. Camera and layer changes, directional lights or targets, caster visibility or transforms, geometry updates, instance counts and matrix versions, and changes to relevant material state trigger an update. The original path handles unsupported inputs such as skinned casters, alpha-cutouts, custom depth materials and non-basic maps. The main scene and any water reflection continue to render per frame. Active flight needs its own performance check.

The candidate keeps the archived regularized mesh and the Phase 2 cameras, resolution, lighting, weather, warm-up and timing windows. The approved hard limits are unchanged. The original airport is captured first in the same Chrome process. SHA-256 verifies the 206 cached elevation tiles against the prior run. The additional URL flag switches on the candidate implementation. [Approved gates](../README.md#proposed-acceptance-criteria) · [Shadow reuse](shadow-reuse.mjs) · [Disposable installer](install.mjs) · [Invalidation test](shadow-reuse.test.mjs).

## Rejected trial and targeted check

The first eight-view run never enabled reuse. The wrapper read the airport object's `location` parameter in place of the browser URL. This explains the unchanged submission counts. C04 passed its refreshed limit at 5.70 ms, while C08 failed CPU submission at 15.825 ms against 7.820 ms. The building and terrain fit gates passed. [First trial gates](evidence/candidate/fit-gates.json) · [First trial timing](evidence/candidate/performance.json).

After fixing the URL binding, the trace identified the ferry-deck car instances as the next reason to rebuild the map. The cache now tracks their instance matrices and counts, and the targeted C04 probe recorded cache hits and 273 draw calls, down from 441. This probe was instrumented and kept outside the eight-view score. [Ferry fallback trace](evidence/instanced-shadow-fallback.json) · [Cache-hit trace](evidence/active-shadow-audit.json).

## First run with active reuse

C04 stayed at 273 draws and 3,043,823 triangles in all three windows. Its CPU p95 moved from 3.51 ms to 9.53 and 12.30 ms, yielding a failed median of 9.53 ms. C05–C08 also failed timing. Host load rose during the slowdown, reaching a one-minute load average of 70.09 in the observation at 14:02 local time. The unchanged per-window C04 draw counts rule out draw-count growth as an explanation for the timing change. The observation does not determine whether the extra time was spent waiting on browser scheduling, driver submission or other resources.

For the final retest, the signature comparison stopped creating temporary arrays for each caster and its matrices. The renderer was restarted in a fresh disposable Chrome process with the same flags, cached elevation inputs and settings as the control. [Active reuse timing](evidence/verified/performance.json) · [Fit failures](evidence/verified/fit-gates.json) · [Pixel consistency check](evidence/verified/pixel-comparison.json) · [Host observations](evidence/host-pressure.txt).

## Final fit retest

All eight views passed the approved gates using the refreshed control. C08 recorded one stall greater than 50 ms within the allowed per-window limit. Frame p95 was 16.7–16.8 ms and frame p99 was 16.8 ms in every view. The renderer retained the exact regularized geometry payload and added no textures. Compared with the earlier unoptimized regularized captures, no more than 0.74% of pixels in any view changed by more than 8 of 255 values in any colour channel. The pixel comparison measures screenshot consistency.

| Fit view | Control CPU p95, ms | Candidate CPU p95, ms | Approved cap, ms | Candidate draw p95 |
| --- | ---: | ---: | ---: | ---: |
| C01 | 5.4 | 5.2 | 6.210 | 637 |
| C02 | 5.4 | 5.4 | 6.210 | 297 |
| C03 | 4.7 | 5.3 | 5.405 | 351 |
| C04 | 5.4 | 5.9 | 6.210 | 273 |
| C05 | 5.5 | 5.2 | 6.325 | 719 |
| C06 | 5.4 | 5.1 | 6.210 | 508 |
| C07 | 5.7 | 5.4 | 6.555 | 708 |
| C08 | 6.8 | 6.5 | 7.820 | 923 |

C04 remains 0.265 ms above the previous 5.635 ms cap. Its current pass follows the approved comparison against the refreshed control. Draws fell from the original regularized candidate's 441 to 273, a 38% reduction. The result does not establish a repeatable CPU reduction against the original 5.80 ms candidate median. The final control, candidate results and pixel comparison were hashed before opening the reserved manifest. [Final fit gate results](evidence/final/fit-gates.json) · [Control timings](evidence/baseline/performance.json) · [Candidate timings](evidence/final/performance.json) · [C04 screenshot](evidence/final/C04.png) · [Frozen selection](evidence/final/selection-freeze.sha256).

## Reserved validation

Both the original and the frozen candidate match 522 of 529 eligible mapped buildings in the three held-out blocks. Coverage is **98.68%**, below the approved **99%** threshold. Both miss the same seven source IDs. The held-out roof p95 profile error is 1.648 m against the 1.70 m cap over 271 eligible cases. The terrain p95 absolute residual is 1.787 m in both arms over 338 eligible checkpoints. The candidate's footprint p10 IoU is 0.99986 across 522 compared wall sections.

All four reserved cameras passed the rendering gates. Candidate frame p95 was 16.7–16.8 ms. Candidate CPU p95 for V01–V04 was 5.005, 5.90, 6.30 and 6.20 ms against matched control values of 5.71, 5.80, 6.40 and 6.42 ms. Both arms used all 206 identical cached elevation responses. The isolated candidate bundle built with public asset copying disabled, and the actual browser scene loaded its normal staged public assets in each capture. [Reserved gates](evidence/reserved/gates.json) · [Geometry summary](evidence/reserved/geometry-summary.json) · [Four reserved comparisons](evidence/reserved/reserved-views.jpg) · [Build log](evidence/reserved/candidate-bundle.log).

The inventory failure blocks selection and ends this run. The original airport builder and environment were restored in the disposable root, and the stable simulator was untouched. The ground and apron phase remains pending after the reserved failure. Any follow-up fit requires fresh reserved evidence under the geographical reconstruction protocol.

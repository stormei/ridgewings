# July 10 cloud-base diagnosis

The [frozen holdout](../low-cloud-holdout/index.html) measured 1,369 m AGL at the cloud base and 1,068 m AGL in both simulator revisions. The cloud error was 301 m against the 173 m IQR limit. The optimized candidate's wind variance passed at normalized RMSE 0.095, compared with 0.410 for stable.

The imported atmosphere currently uses unheated profile surface temperature and dew point to estimate condensation. Its buoyancy calculation adds the stored source heat before applying the ascent lapse rates. The same condensation height feeds cloud reachability, source shading, and the renderer's placement of thermal clouds.

Repeating the existing candidate cloud-source sampling over July 10 logged a median source temperature excess of 5.17–6.31 K across the six windows. Computing an undiluted Bolton condensation height with that excess moved the window medians into the 1,471–1,833 m range. Only the first two windows had existing plume tops that reached this alternative height. This diagnostic evaluates heights of the original sampled sources and does not evolve a replacement cloud or wind field. The full source counts are recorded in [source-audit.json](source-audit.json).

A separate calculation used hydrostatic pressure weights to mix potential temperature and water-vapour mixing ratio over the lowest 500 m. On this case, the median of the six approximate mixed-layer cloud bases was 1,106 m AGL, compared with 1,068 m for the existing unheated surface calculation. The two Lindenberg launches were both at 112 m MSL, 39 m above the 73 m Falkenberg reference datum. These differences are each smaller than the measured cloud-base error. The frozen observation evaluator uses the same datums and forcing conventions as before.

A fixed cloud-height offset cannot address cloud reachability or the pressure and moisture changes during ascent. The [proposed experiment](proposed-protocol.md) tests the coupled heat and moisture path and preserves the original tests as release gates.

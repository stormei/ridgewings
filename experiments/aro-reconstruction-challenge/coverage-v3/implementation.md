# Årø measured-roof experiment

The approved boundary is E 410395–412595 and N 6957434–6959434 in ETRS89 / UTM zone 32N. This iteration starts from the checksum-verified coverage-v2 candidate and runs in the disposable Årø scene at port 4196. It fits only three sites from the 16 previously opened misses. [Approved protocol](README.md) · [AOI](../aoi.geojson)

## Evidence and implementation

Geovekst’s Bilde Molde Åndalsnes 2026 project 6648 supplied the 26 August 2026 photogrammetric COPC returns in UTM32 / NN2000, licensed CC BY 4.0. Both source tile checksums and the archived 2 m Kartverket NHM bare-earth raster checksum accompany the derived outlines. Kartverket distributes the raster under CC BY 4.0. Raster acquisition dates vary by source. Individual cell acquisition dates are unknown. The 0.5 m footprint analysis cell and 2 m roof mesh spacing are processing resolutions. Surveyed façade accuracy and site-level vertical uncertainty remain unknown. Geometry was derived from the licensed point cloud and elevation raster. [Geovekst project report](https://hoydedata.no/LaserServices/REST/DownloadPDF.ashx?projectId=6648) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) · [Kartverket usage terms](https://www.kartverket.no/api-og-data/vilkar-for-bruk) · [Raster export](../REPLAY.md)

The fitter traces a connected elevated component around each opened registry point. It checks the area, crop edges, central polygon validity, and outline agreement at 2.5, 3 and 3.5 m above the DTM. It clips a 2 m roof mesh to the traced perimeter and interpolates absolute roof elevations from nearby source samples. The roof model preserves elevation variation visible in the cloud, with smoothing at level changes and edges. Vertical walls, footing depth, colours and materials are inferred. Actual wall-to-eave offsets, windows, roof finish and exact junction details remain unknown. Distinct walls inside five multi-record roof groups and the location of the unresolved accessory building remain unverified. [Derivation](derive-outlines.py) · [Runtime mesh](observed-roof.mjs) · [Isolated installer](install.mjs)

| Opened site | Traced roof area | Threshold agreement IoU | Measured height above historical DTM, p10 / median / p90 | Exported triangles |
| --- | ---: | ---: | ---: | ---: |
| D06 | 214.00 m² | 0.9831 | 4.36 / 6.41 / 7.47 m | 404 |
| D07 | 212.88 m² | 0.9817 | 4.74 / 6.13 / 7.20 m | 428 |
| D15 | 863.25 m² | 0.9957 | 4.12 / 5.96 / 7.06 m | 1,244 |

All three meshes are watertight. Their exported wall sections agree with the input roof traces at IoU ≥0.99997 and centroid error <0.001 m. These checks measure faithful export of the reconstructed outline. Independent surveying would be needed to establish the true wall location. All pre-existing geometric export rows are identical and all 775 eligible OSM ways are present. The three modeled sections resolve three opened misses under the one-to-one 1 m rule. The original independent score remains 94/110. [Opened-site results](evidence/known-fit.json) · [Source hashes and outlines](evidence/roof-outlines.json)


## Footing correction

The first prototype passed the eight rendering checks, the prior geometry regressions and the V04 runway check. The added-site contact measurement rejected it. Peak exposed footing gaps were 0.827 m at D06, 0.022 m at D07 and 0.386 m at D15 against a 0.25 m limit. The second prototype extends the inferred subsurface geometry by 0.98 m at D06 and 0.54 m at D15. It retains the traced plan geometry and roof elevations. [First fit gates](evidence/prototype-1/fit/gates.json) · [Correction script](adjust-footings.py)

## Reproduction

Use the project GIS environment with laspy and lazrs for `derive-outlines.py`, supplying the opened diagnostic records, archived DTM, north tile, airport tile and output path in that order. Give `install.mjs` the disposable stage, previous verified frozen runtime and resulting outlines. Export with `../buildings.mjs` and run `known-fit.py` against the previous and new exports. Fit captures use the existing `../stability/capture-arm.sh` and the approved C01–C08 route. Three additional inspection cameras record the roofs and rendered terrain at the opened sites. V04 repeats the already revealed runway clearance check. Use `contact.py` to measure gaps from the detail capture. If repeating the footing correction, provide `adjust-footings.py` with the first outlines, first contact metrics and corrected outline output path, then install and capture again. Evaluate fit against the frozen controls before creating the pre-unsealing commitment. The cohort scorer consumes the exact committed export, scorer, rules and 191-point sample and writes aggregate metrics. [Camera settings](detail-cameras.json) · [Fit gates](fit-checks.sh) · [Freeze](freeze-fit.py) · [Scorer](score-fresh.py)

## Isolation and resources

Both building prototypes used the disposable scene, the local Chrome renderer and the archived inputs. The first packaging check copied the simulator’s public assets, briefly bringing added disk use to 2.4 GiB against the 2 GiB budget. The copied bundle was deleted. Subsequent bundle verification disables public-asset copying and uses the scene’s existing local assets.

The corrected bundle used 82 MiB and passed production bundling. Nine urban, roof-material and runway regression tests passed. The stable simulator's tracked diff hash matched its pre-experiment value. [Test log](evidence/node-tests.tap) · [Frozen runtime checksums](evidence/runtime-sha256.txt)

## Corrected fit results

All 23 fit checks passed. The largest footing gap was 0.022 m at 205 sampled perimeter vertices, against the 0.25 m limit. The roof meshes show visible faceting at the 2 m spacing and the façades use plain inferred finishes. Rendered terrain p95 absolute error was 1.651 m against 1.651 m in the control. The geometry check found 94,375 in-scope triangles with zero degeneracies or non-finite coordinates. V04 confirmed the runway was clear of vessels in the stationary capture profile. [Fit gates](evidence/fit/gates.json) · [Terrain contact](evidence/detail-contact.json) · [Runway view](evidence/details/V04.png)

The 24 sampling windows had zero stalled frames and zero WebGL errors. Browser logs recorded a missing favicon, blocked font requests and unsuccessful supplemental elevation requests. The settled terrain and timing windows passed the comparison. [Performance data](evidence/performance.json)

| Camera | Frame p95, ms | CPU submission p95, ms | CPU cap, ms |
| --- | ---: | ---: | ---: |
| [C01](evidence/calibration/C01.png) | 16.710 | 5.400 | 6.210 |
| [C02](evidence/calibration/C02.png) | 16.700 | 5.300 | 6.210 |
| [C03](evidence/calibration/C03.png) | 16.710 | 5.505 | 5.986 |
| [C04](evidence/calibration/C04.png) | 16.700 | 5.400 | 6.210 |
| [C05](evidence/calibration/C05.png) | 16.700 | 5.900 | 6.325 |
| [C06](evidence/calibration/C06.png) | 16.700 | 4.700 | 6.210 |
| [C07](evidence/calibration/C07.png) | 16.700 | 4.600 | 6.555 |
| [C08](evidence/calibration/C08.png) | 16.710 | 5.200 | 7.820 |

[Roof view D06](evidence/details/D06.png) · [Roof view D07](evidence/details/D07.png) · [Roof view D15](evidence/details/D15.png)

## Sealed 191-point holdout

**Failed coverage.** The frozen coverage-v2 control and corrected candidate each matched **156 of 191 Kartverket points (81.68%)** against the **190 of 191** requirement. Both left 35 unmatched, with zero ambiguities and zero newly lost matches. Selection applied a 25 m buffer around the opened sites in the fresh spatial cohort. The cohort was drawn from the December 2026 Matrikkelen Bygningspunkt extract, supplied by Kartverket under CC BY 4.0. The scorer opened it once after the passing fit and scoring rules were frozen. [Catalogue](https://data.norge.no/nb/datasets/1709665c-99c0-30bf-8d16-bb821ebdc0bc/matrikkelen-bygningspunkt) · [Pre-unsealing commitment](evidence/commitment.json) · [Aggregate score](evidence/fresh-holdout-result.json)

The failed coverage gate blocked ground and apron work. The three additions remain in the isolated experimental scene.

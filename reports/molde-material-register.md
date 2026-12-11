# Molde building material register

21 September 2026. No scenery or material values changed during this register pass.

**10558 entries:** 10526 generic buildings, 30 authored models, plus researched candidates without an individual runtime model. The 50 researched candidates are included, not an additional 50 buildings.

OSM colour tags actually used by the generic renderer: **3 wall colours, 1 roof colours**. All other generic colours are estimated defaults.

[Complete searchable per-building JSON register](molde-material-register.json) · [Street View notes](molde-next-50.md) · [Aerial/3D evidence and corrections](molde-aerial-3d-review.md)

## How to read it

- **Observed:** descriptive visual evidence, partial or overview-only; never calibrated RGB. Capture date is retained where known.
- **OSM-tagged:** map contributor value; not independently verified. Raw tags are retained even when the renderer ignores them.
- **Estimated/default:** deterministic generic palette or manually authored approximation. A researched building does not make its exact render colour verified.
- `rendered` contains current base material colours, not final sunlit screen pixels. Textures, lighting and tone mapping change their appearance.
- Full JSON entries retain wall/roof/material tags, Street View notes, roof observations, current render values, coordinates, OSM links and follow-up flags. Null means unknown or not assigned, not black.

## Roof comparison: 50 researched candidates

| Rank | Building / OSM ID | Observed roof | Evidence | Current roof base | Model |
|---:|---|---|---|---|---|
| 1 | [Glamox](https://www.openstreetmap.org/way/183284347) (183284347) | Pale silver/white and dark charcoal sections; rooflight rows | observed-partial | #50595c / #b9bfbc | authored-simplified |
| 2 | [ASKO Molde](https://www.openstreetmap.org/way/647795086) (647795086) | Grey with substantial dark solar-panel arrays | observed-partial | #777d7e | authored-simplified |
| 3 | [Roseby](https://www.openstreetmap.org/relation/13126942) (r13126942) | Mixed light/medium/dark grey roof plates | observed-partial | Not assigned | not-individually-rendered |
| 4 | [Oskar Sylte](https://www.openstreetmap.org/way/182591921) (182591921) | Bright silver/white; repeated rooflights | observed-partial | #bac0bc | authored-simplified |
| 5 | [Molde Storsenter](https://www.openstreetmap.org/way/976350862) (976350862) | Dark grey compound roofs | observed-overview-only | #555a5a | generic |
| 6 | [Unnamed school (OSM 976348116)](https://www.openstreetmap.org/way/976348116) (976348116) | Dark grey and bright white roof sections | observed-partial | #555a5a | generic |
| 7 | [Unnamed hospital (OSM r13126943)](https://www.openstreetmap.org/relation/13126943) (r13126943) | Grey flat roofs; plant boxes | observed-partial | Not assigned | not-individually-rendered |
| 8 | [Elmobygget](https://www.openstreetmap.org/way/173353997) (173353997) | Dark grey with lighter perimeter sections | observed-partial | #535a5c | authored-simplified |
| 9 | [Unnamed warehouse (OSM 173360542)](https://www.openstreetmap.org/way/173360542) (173360542) | Grey warehouse roofs | observed-overview-only | #555a5a | generic |
| 10 | [Træffhuset](https://www.openstreetmap.org/way/121271819) (121271819) | Broad grey roof; lower end volume | observed-partial | #646963 | generic |
| 11 | [Molde Storsenter](https://www.openstreetmap.org/way/172567329) (172567329) | Broad dark roof | observed-partial | #646963 | generic |
| 12 | [Idrettens hus](https://www.openstreetmap.org/way/375783901) (375783901) | Broad dark roof; lower volumes | observed-partial | #454d50 | authored-simplified |
| 13 | [Akerhallen](https://www.openstreetmap.org/way/179060257) (179060257) | Pale silver shallow-pitched roof | observed-partial | #a0a8a8 | authored-simplified |
| 14 | [Unnamed retail (OSM 802420811)](https://www.openstreetmap.org/way/802420811) (802420811) | Unknown | outdated-imagery-unverified | #646963 | generic |
| 15 | [Unnamed commercial (OSM 401863788)](https://www.openstreetmap.org/way/401863788) (401863788) | Grey multi-wing roofs; inset strip | observed-partial | #555a5a | generic |
| 16 | [Bergmo ungdomsskole](https://www.openstreetmap.org/way/241256139) (241256139) | Dark grey parallel raised strips | observed-partial | #646963 | generic |
| 17 | [Fylkeshuset](https://www.openstreetmap.org/way/477258059) (477258059) | Grey flat roofs; long pale raised strip | observed-partial | #666d6f | authored-simplified |
| 18 | [Roseby Vest](https://www.openstreetmap.org/way/976337539) (976337539) | Grey roof plates | observed-overview-only | #646963 | generic |
| 19 | [Romsdalskvartalet](https://www.openstreetmap.org/way/320343049) (320343049) | Stepped/angled grey roofs | observed-overview-only | #646963 | generic |
| 20 | [Lønsethagen / dealership complex](https://www.openstreetmap.org/way/173353998) (173353998) | Stepped grey roofs; raised blocks | observed-partial | #72797b | authored-simplified |
| 21 | [XL-Bygg / Dale](https://www.openstreetmap.org/way/945979333) (945979333) | Irregular grey roof compound | observed-partial | #697171 | authored-simplified |
| 22 | [Unnamed university (OSM 83951046)](https://www.openstreetmap.org/way/83951046) (83951046) | Dark northern and light grey southern roof; bright central strip | observed-partial | #555a5a | generic |
| 23 | [TB bilpleie-area commercial building](https://www.openstreetmap.org/way/393295960) (393295960) | Angular/triangular grey roof plan | observed-partial | #71787a | authored-simplified |
| 24 | [Unnamed school (OSM 611551598)](https://www.openstreetmap.org/way/611551598) (611551598) | Grey stepped/angled wings | observed-overview-only | #555a5a | generic |
| 25 | [Molde Havneterminal](https://www.openstreetmap.org/way/173301336) (173301336) | Dark grey twin shallow gables | observed-partial | #666e70 | authored-simplified |
| 26 | [Unnamed civic (OSM 976338147)](https://www.openstreetmap.org/way/976338147) (976338147) | Reddish pitched and grey/pale sections | observed-partial | #646963 | generic |
| 27 | [Unnamed apartments (OSM 976342247)](https://www.openstreetmap.org/way/976342247) (976342247) | Grey/light segmented roofs | observed-overview-only | #646963 | generic |
| 28 | [Unnamed apartments (OSM 976348871)](https://www.openstreetmap.org/way/976348871) (976348871) | Mixed roof volumes around courtyard | observed-overview-only | #646963 | generic |
| 29 | [Astero](https://www.openstreetmap.org/way/241255813) (241255813) | Charcoal and medium-grey roof strips | observed-partial | #555b60 / #767e83 | authored-simplified |
| 30 | [Unnamed apartments (OSM 937743168)](https://www.openstreetmap.org/way/937743168) (937743168) | Unknown | outdated-imagery-unverified | #555a5a | generic |
| 31 | [Unnamed school (OSM 121511532)](https://www.openstreetmap.org/way/121511532) (121511532) | Dark grey and bright white sections | observed-partial | #555a5a | generic |
| 32 | [Unnamed yes (OSM 183316787)](https://www.openstreetmap.org/way/183316787) (183316787) | Dark-grey service/hangar roof | observed-partial | #646963 | generic |
| 33 | [Unnamed school (OSM 1075327150)](https://www.openstreetmap.org/way/1075327150) (1075327150) | Unknown | outdated-imagery-unverified | #555a5a | generic |
| 34 | [Unnamed retail (OSM 500975391)](https://www.openstreetmap.org/way/500975391) (500975391) | Dark grey compound roofs | observed-overview-only | #646963 | generic |
| 35 | [Unnamed commercial (OSM 976347661)](https://www.openstreetmap.org/way/976347661) (976347661) | Grey roof volumes | observed-overview-only | #646963 | generic |
| 36 | [Molde bakeri](https://www.openstreetmap.org/way/182593958) (182593958) | Medium grey; pale rooflight row | observed-partial | #747b7e | authored-simplified |
| 37 | [Moldehallen](https://www.openstreetmap.org/way/312602312) (312602312) | Broad grey roof, partly framed | observed-overview-only | #555a5a | generic |
| 38 | [Unnamed warehouse (OSM 824967196)](https://www.openstreetmap.org/way/824967196) (824967196) | Blue-grey pitched hall; footprint association uncertain | observed-partial | #555a5a | generic |
| 39 | [Unnamed warehouse (OSM 976349653)](https://www.openstreetmap.org/way/976349653) (976349653) | Separate grey roof volumes | observed-overview-only | #646963 | generic |
| 40 | [Unnamed school (OSM 741842409)](https://www.openstreetmap.org/way/741842409) (741842409) | Dark charcoal pitched/hipped roofs | observed-partial | #646963 | generic |
| 41 | [Unnamed hospital (OSM 945978282)](https://www.openstreetmap.org/way/945978282) (945978282) | Light grey comb-shaped roof and darker southern wing | observed-partial | #555a5a | generic |
| 42 | [Fuglset retail building](https://www.openstreetmap.org/way/683175679) (683175679) | Stepped dark flat roofs | observed-partial | #4c5355 | authored-simplified |
| 43 | [Unnamed commercial (OSM 976344688)](https://www.openstreetmap.org/way/976344688) (976344688) | Grey long hall roof | observed-overview-only | #555a5a | generic |
| 44 | [Unnamed commercial (OSM 976345520)](https://www.openstreetmap.org/way/976345520) (976345520) | Dark-grey stepped/perimeter roof | observed-partial | #555a5a | generic |
| 45 | [Molde Storsenter](https://www.openstreetmap.org/way/976330680) (976330680) | Dark grey compound roofs | observed-overview-only | #555a5a | generic |
| 46 | [Wist Last & Buss](https://www.openstreetmap.org/way/742828107) (742828107) | Broad grey stepped roof | observed-partial | #7c8182 | authored-simplified |
| 47 | [Frydenbø Molde](https://www.openstreetmap.org/way/683177384) (683177384) | Pale/medium grey; raised service structure | observed-partial | #939da0 | authored-simplified |
| 48 | [Unnamed school (OSM 938012281)](https://www.openstreetmap.org/way/938012281) (938012281) | Red/orange roof | observed-partial | #646963 | generic |
| 49 | [Unnamed transportation (OSM 976342249)](https://www.openstreetmap.org/way/976342249) (976342249) | Grey workshop roof volumes | observed-overview-only | #646963 | generic |
| 50 | [Unnamed apartments (OSM 976346337)](https://www.openstreetmap.org/way/976346337) (976346337) | Grey/light segmented roof | observed-overview-only | #646963 | generic |

## Priority follow-up

Reconcile observed roof colours with generic defaults first (for example Kvam school and Råkhaugen). Keep mixed roofs split by building volume. Do not automatically apply a single observed colour to an entire complex. Nardo Bil, Årølia skole and Tiriltungevegen need newer roof evidence. Legacy authored models have swatches recorded, but material-role assignment remains manual.

Regenerate using `node scripts/build-molde-material-register.mjs` after scenery changes. The register samples current generic geometry colours and authored material swatches without editing the renderer.

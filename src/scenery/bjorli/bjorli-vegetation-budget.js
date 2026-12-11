// Bjorli uses image-based trees at every distance: two triangles per woodland stand,
// no live branch geometry, tree shadow passes, or detailed/card LOD overlap.
export const BJORLI_VEGETATION_BUDGET=Object.freeze({
 maxCards:800,radius:1100,fadeStart:650,fadeEnd:1050,
 candidatesPerTile:140,variants:2,atlasCellSize:160,
 grassTufts:6500,grassBladesPerTuft:5,
});

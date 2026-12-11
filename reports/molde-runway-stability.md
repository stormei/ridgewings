# Molde runway / industrial roof stability — 2026-09-22

- Runway end designations checked against Avinor ENML chart: **07** at the west end, **25** at the east end. https://aim-prod.avinor.no/no/AIP/View/Index/142/2025-09-04-AIRAC/graphics/393913.pdf
- CC0 Clean Asphalt by Dimitrios Savva / Poly Haven, 1K diffuse map, repeated at the published 2.1 m physical scale with mipmaps and anisotropic filtering. https://polyhaven.com/a/clean_asphalt
- Original paint is composited within the same PBR material as asphalt: no separate paint-plane depth conflict. Includes end numbers, threshold bars, edge lines, centreline, aiming points and restrained touchdown wear. This is a visual approximation, not a surveyed replica of every ENML marking/displaced threshold.
- Terrain fragments within the Molde runway footprint are discarded, preventing terrain LOD polygon offsets from pulling aerial-image pavement through the runway. Other airports are unchanged.
- Brunvoll factory and Glamox building bodies no longer have hidden upward caps immediately beneath their separate roofs.
- Glamox's alternate roof finish is now a shader colour region on the main roof, replacing the 16 mm overlapping sheet. Footprints and bridge unchanged.

Validation: both runway ends and both roofs inspected in the browser diagnostic; gameplay successfully launched with no new shader errors. Geometry/unit tests and production build pass. The diagnostic does not establish that every flicker at every gameplay camera distance has been eliminated; a long-distance/cockpit flight pass may still reveal small-detail depth precision limitations.

Clouds, sky, flight dynamics and water settings are untouched.

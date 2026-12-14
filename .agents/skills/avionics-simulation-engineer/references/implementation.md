# Flightline implementation guide

## Trace the current path

Verify these starting points against the checkout. Treat existing code and `docs/shared-lx-instruments.md` as evidence of simulator behaviour only.

- Follow aircraft selection, JSBSim samples, map inputs, settings and instrument updates in `src/app/game.js`. Check `src/flight/variometer.js` for mechanical and electronic responses. Determine whether showcase or inspection routes substitute data. Trace the 120 Hz JSBSim step separately from sensor sampling, filtering, display refresh and browser rendering.
- For LX instruments start in `src/flight/instruments/lx/`. Trace `navigation.js` for profiles, state and telemetry conversion, `navigation-actions.js` for commands, `map-geography.js` for projection and navigation, `navigation-renderer.js` for drawing and `control-panel.js` for the popout. Follow `hardware.js` through `src/flight/instruments/cockpit-interaction.js` for picking and capture.
- Compare `aircraft/as33/avionics.js` and `aircraft/as33/lx9070-controls.js` with `src/aircraft/discus/discus2c-aircraft.js`. Check both AS 33 variants when shared code changes. LX profile drawing sizes do not establish physical LCD dimensions or native pixels. The existing LCD click opens a popout. It provides no evidence of real touchscreen support.

## Instrument contract and reuse

Document a versioned interface with field names, types, units, axes, datum, ranges, validity, update rate, timestamp semantics and ownership. Reuse existing interfaces where they fit. Assign each responsibility to one side of the interface.

| Boundary | Responsibility |
| --- | --- |
| Installation adapter | Map JSBSim properties, power, sensor availability, aircraft configuration, panel transforms, mesh names, UVs and physical inputs into typed samples and semantic events. Route authorized output commands back to the correct system. |
| Shared device | Own per-instance state, calculations, mode transitions, timing, persisted settings, indications and command outputs. Select documented device differences by configuration. Keep aircraft IDs, renderer globals and aircraft imports outside the core. |
| Presentation | Draw screens, needles, annunciators and control feedback from the same state. Let cockpit and popout share one instance. Isolate separately installed instruments unless a documented bus synchronizes them. |

Use the same core in the browser and headless tests. Drive it from explicit simulation time and ordered inputs. Define simultaneous-event priority, sampling, filters, latency, missing or stale input, reset, pause, seek, persistence and disposal. Keep wall time, network completion order, rendering cadence and diagnostic reads from advancing device state. Replay from a snapshot or known reset. Test that switching aircraft leaves no listeners, power state or previous selections behind.

For LX, inspect `update(frame, now)`, `action(name, direction)`, `draw(ctx, width, height)` and `reset()` and preserve existing adapter contracts. Trace `speedKts`, `altitudeM`, `varioMps`, `headingDeg`, `bankRad`, `pitchRad` and milliseconds to their producers. World coordinates use metres with x east and z south. Convert north once. Check task advancement against manual waypoint browsing and guard against double application of a setting echoed by the host. Replay common fixtures through distinct adapters and concurrent instances. Record untested installations.

## Controls and screens

Build a transition table keyed by current mode, event, guard and duration, next mode, outputs, side effects and evidence ID. Cover supported startup, self-test, normal pages, settings, alerts, degraded modes and shutdown. Make unsupported behaviour visible in the matrix. Check switch positions, encoder direction and detents, press versus turn, hold/repeat boundaries, release and cancellation. Map touch through surface UVs, atlas offset, orientation and logical screen coordinates. Test edges, drag thresholds, focus loss, occlusion, pointer capture and conflicts with camera controls.

Reconstruct layouts in logical coordinates from applicable references. Specify page hierarchy, softkey context, typography, symbols, colour, units, rounding, clipping, contrast, blink phase, refresh and invalid-value indications. Test long labels, extrema, dimming and off states. Keep UI artwork original or licensed. For analog instruments verify calibration points, nonlinear scales, direction, stops, damping, parallax and return behaviour.

## Navigation and map data

Specify model, domain and units for each calculation. Distinguish IAS, TAS and groundspeed, heading and track, true and magnetic reference, wind conventions, pressure altitude, MSL and AGL. Check distance, bearing, cross-track error, time estimates, glide predictions and variometer response only where in scope. Document approximations and limits, including the basis of any local projection, aircraft polar or wind model. Inspect existing display-side arithmetic when tracing an error.

Pin a lawful offline data snapshot for tests. Record source, version, effective period, bounds, CRS, axis order, height datum, units, precision, simplification, interpolation, missing coverage and attribution for each layer. Keep geographic calculations separate from display projection. Test north-up and rotated maps, zoom, clipping and tile seams. Check waypoint identity, duplicates, ordering, task changes and arrival boundaries. Exercise terrain voids and datum conversions. For airspace verify horizontal geometry including holes or arcs, floor and ceiling references, activation time and boundary policy. Distinguish absent, expired or unknown data from a clear area. Avoid live data dependencies in regression cases.

## Mechanical reconstruction and photorealistic finish

For photo-guided work use `skills/aircraft-visual-refinement/SKILL.md`. Identify the installed variant's authoritative Blender master and export scene. For the AS 33 Me use `aircraft/as33-me/AS33-Me-electric.blend`. Verify linked libraries, textures, bake paths and export destinations stay isolated. If the master is unavailable, record the asset blocker and continue independent work.

1. Establish panel datum, units, scale and axes from applicable drawings. Record cutout, bezel, corner radii, fastener spacing, recess, screen aperture, glass thickness, knob centres, travel, pivots and clearances with tolerances. Register photos against known landmarks. Mark estimated depth or hidden hardware as inferred.
2. Model fixed and moving parts separately in the master. Match silhouettes, bevel highlights, normals, label placement, UV scale and pivot axes at cockpit distance. Sweep intermediate positions and endpoints for collisions and picking alignment.
3. Calibrate PBR base colour, metallic response, roughness and normal detail under controlled light. Bake ambient occlusion with recorded settings and UV padding. Avoid double shading, baked moving shadows or darkening emissive pixels. Separate cover glass, display emission, dial and needle depth. Test reflections, transmission, depth sorting, glare, readability and z-fighting under daylight, low sun, oblique and dim conditions.
4. Save the master and reproducible bake/export recipe. Verify regenerated GLB transforms, sanitized node names, animation targets, material slots, texture colour spaces and UV sets against runtime bindings. Trace runtime overrides. Keep geometry, material, texture and animation fixes reproducible from the master.

## Project checks

Select affected checks on the project Node version. Inspect output paths first. Add focused scenario tests for uncovered requirements in the isolated candidate.

```sh
node --test tests/lx-navigation.test.mjs tests/lx-cockpit-interaction.test.mjs
node --test tests/discus-cockpit-state.test.mjs tests/discus-cockpit-controls.test.mjs tests/discus2c-navigation-geography.test.mjs tests/discus2c-screen-artwork.test.mjs tests/discus2c-game.test.mjs
node --test tests/variometer.test.mjs
node --test tests/as33-triangle-budget.test.mjs tests/as33me-panel-controls.test.mjs tests/as33me-control-travel.test.mjs
```

For browser changes use `npm run dev` and `npm run build` in isolation. Check the served and packaged assets against the intended export. After model updates refresh the local interactive viewer in the Codex webview with orbit, zoom, exterior and detail views. For example, inspect `/aircraft/as33-me/view.html#navigation` and exercise the same controls in a running flight. Separate demonstration inputs from real simulator telemetry. Report the viewer link and verified routes.

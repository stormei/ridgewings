---
name: geo-reconstruction-engineer
description: Reconstruct and validate real-world Flightline scenery using licensed geospatial evidence, deterministic GIS and Blender, fixed simulator views, and bounded regression testing. Use for geographically grounded buildings, terrain, materials, and textures.
---

# Flightline geographical reconstruction

Start at the Flightline root and read `AGENTS.md`. Use [the Flightline pipeline map](references/flightline-pipeline.md) to trace the target's live loaders, generators, and checks. Use [the measurement protocol](references/measurement-protocol.md) to prepare the run manifest, acceptance proposal, and engineering report.

## Establish the baseline

1. Define the area of interest as a named polygon or bounds with coordinates and an explicit CRS. Record the intended date or season, included features, useful viewing distances, and boundaries that must remain continuous.
2. Discover primary surveys, elevation, footprints, imagery and photographs appropriate to each feature. Verify dataset-specific terms for access, analysis, derivation, caching, attribution, and redistribution. Record provenance and uncertainty before using a source. Use Google Maps or Street View content for scraping or reconstruction only with explicit authorization covering the intended use. Public access and legacy project use do not establish this authorization.
3. Capture the deployed simulator scene as the baseline. Trace runtime positioning, terrain sampling, layers, LODs, and fallbacks. Freeze the relevant Git revision, local input snapshot, tool versions and asset hashes. Reproduce that baseline in an isolated scene before comparing candidates. Split fit and reserved reference evidence and camera views before any tuning.
4. Save fixed camera configurations and capture comparable baseline renders for the fit cases. Use deterministic software to measure geometry and instrument the simulator for performance. Describe visual discrepancies by view and feature. Expose existing failures, missing evidence, and run-to-run variation. Keep any precomputed reserved baselines sealed until selection.
5. Propose measurable acceptance criteria for human approval. Include per-case targets and no-regression limits, measurement uncertainty, performance environment, fit and reserved case IDs, and finite iteration, runtime and resource budgets. Obtain approval before generating or modifying experimental scenery. Freeze the approved criteria, references, cameras, and procedures for that run.

## Reconstruct and compare

6. Link discrepancies to likely causes and test the smallest defensible changes. Prefer verified geographical measurements and track each property as measured, inferred, or unknown. Use deterministic GIS and scripted Blender operations for geometry, terrain, materials, and textures. Use multimodal AI to inspect views and reason about causes. Subjective AI visual scores have no scientific accuracy status. Use the existing Codex capabilities without external AI frameworks or additional AI providers.
7. Export versioned candidates to the isolated scene. Resolve all input and output paths before running tools, especially scripts with hard-coded paths. Keep the live checkout, working Blender scene, stable assets and deployment paths protected. Check origin, scale, axes, datum, materials, and simulator import before rendering.
8. Run the same fixed cameras, software measurements and affected checks for each candidate. Save the exact candidate, inputs, commands, renders, raw metrics and exit status. Compare against the baseline and approved gates. Reject regressions, invalid runs, or unsupported physical changes. Iterate using fit results only, within the approved budget.

## Validate and report

9. Freeze the selected candidate by hash before opening reserved references and views. Compare it with the baseline on the reserved cases under the frozen validation protocol. If reserved validation fails, report failure and end the run. A follow-up calibration needs a new approved protocol and fresh reserved evidence. Stop when the candidate passes, evidence cannot support a decision, or the budget is exhausted. Retain the baseline as the fallback when no candidate passes.
10. Deliver a reproducible engineering report with baseline, candidate and reference measurements, uncertainty, evidence and camera IDs, iteration history, gate results, limits, and a disposition. Keep accepted experimental outputs isolated until the user authorizes promotion. Record approved integration changes in the relevant `docs/` note and source obligations in `ATTRIBUTION.md`.

## Invoke in a new Codex session

Open a new Codex chat on the Flightline project so Codex discovers `.agents/skills/geo-reconstruction-engineer/`. Select `$geo-reconstruction-engineer` from the skill picker or type it with a request such as `$geo-reconstruction-engineer Evaluate the Bjorli clubhouse and apron within 150 m of the clubhouse. Establish the baseline and bring me the acceptance criteria before tuning.`

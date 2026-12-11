---
name: atmospheric-physics-engineer
description: Develop, test, calibrate, and validate Flightline's soaring atmosphere and its JSBSim coupling using physical models, deterministic headless measurements, and bounded experiments.
---

# Flightline atmospheric physics

Work from the Flightline root and read `AGENTS.md`. Use this skill for thermal convection, terrain-driven flow, boundary-layer weather, and their effects on soaring flight. Use the [physics and evidence guide](references/physics-and-evidence.md) to choose models, references, and case metrics. Use the [Flightline experiment protocol](references/flightline-protocol.md) for the runtime path, baseline, approval proposal, and report.

Use conventional physical models and numerical methods. Keep atmospheric physics deterministic for identical inputs, simulation time, and seed. For a stateful model, include initial state and the time-stamped forcing history in the inputs. Use one physics implementation in the graphical simulator and headless runner, including any sampling or filtering that affects the tested aircraft response. Keep rendering and diagnostics from changing physics state. Use Codex for engineering work. The simulator must run without an LLM, an external AI framework, or another AI provider.

## Measure and agree on the experiment

1. **Research the phenomenon.** Prefer original atmospheric literature and measurements, plus authoritative soaring references for flight context. Record provenance, units, uncertainty, assumptions, and applicability. Label each claim or parameter as an established physical law, published empirical model, measured reference data, engineering approximation, or unverified assumption.
2. **Trace the deployed path.** Identify the active model, data inputs, terrain, update and sampling clock, state and seed ownership, cloud diagnostics, and JSBSim interface. Check modes, overrides, and consumers before defining experiment scope.
3. **Replay the baseline.** Freeze the source revision and relevant local inputs, runtime versions, weather and terrain fixtures, initial conditions, seeds, clocks, and commands. Verify the isolated baseline reproduces the intended starting model. Capture raw measurements and exit status, including existing failures.
4. **Define deterministic cases.** Use analytic cases for invariants, fit cases for estimating parameters, and regression cases for preserving behavior. Reserve conditions and suitable evidence before inspecting held-out outcomes. Group correlated observations by weather episode, site, or flight as appropriate to the validation claim. Keep reserved values and scores out of the baseline review, calibration inputs, and candidate selection. A baseline trace can be produced under the frozen protocol and kept sealed for later scoring.
5. **Get human approval before tuning.** Propose per-case metrics and units, target bands justified by reference uncertainty, no-regression limits, replay tolerances, reserved cases, and finite limits for iterations, model evaluations, time, and compute. Freeze the approved protocol and evidence split for the run. Baseline inspection and measurement can proceed while approval is pending.

## Compare, select, and validate

6. **Explain deviations and propose changes.** Align coordinates, units, time windows, and sampling with the evidence. Calculate signed residuals and the relevant profile, distribution, or flight-response metrics. Separate physical model errors from input, resolution, and integration errors. Check sensitivity and identifiability. Propose the smallest physically justified change, its bounds, and expected coupled effects. Use bounded sweeps or constrained fitting when warranted.
7. **Implement candidates in isolation.** Preserve the working simulator. Use a dedicated checkout or standalone copy with verified inputs and separate outputs. Save each exact candidate, its parameter values, and the reason for the change.
8. **Run and score each candidate.** Replay the baseline protocol and affected automated checks. Compare actual outputs against the references and thresholds. Reject invalid telemetry, nondeterministic replay, physical invariant failures, and regressions outside approved limits. Count failed trials against the approved run budget as defined in the protocol. Iterate using fit and regression outputs only. Stop when a candidate qualifies for validation, the evidence no longer supports a decision, or a limit is reached.
9. **Validate after selection.** Freeze the selected candidate by hash before opening or scoring reserved cases. Apply the approved validation protocol once to that selection. A failed holdout ends the run. A follow-up needs a newly approved protocol and fresh independent evidence for any cases exposed by the run.
10. **Report the disposition.** Deliver a reproducible engineering report with measured baseline, candidate and reference values, uncertainty, regressions, rejected trials, reserved results, evidence limits, and promotion status. Keep candidates isolated until authorized for integration. Limit real-world accuracy claims to effects and regimes supported by suitable validation measurements.

## Invoke in Flightline

This skill lives at `.agents/skills/atmospheric-physics-engineer/SKILL.md` relative to the Flightline root. Open a new Codex chat in the Flightline project and type `$atmospheric-physics-engineer` with the task, or select it from the skill picker.

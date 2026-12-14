---
name: avionics-simulation-engineer
description: Reconstruct, integrate, test and improve Flightline cockpit instruments and avionics across aircraft using manufacturer evidence, Blender masters, deterministic simulation and measured regression tests.
---

# Flightline avionics simulation

Work from the Flightline root and read `AGENTS.md`. This work is exclusively for entertainment simulation. Exclude real-world navigation, certified avionics use and claims of manufacturer endorsement. Never copy proprietary firmware or bypass access restrictions.

Use Codex for research, reasoning, implementation, visual discrepancy analysis and improvement strategies. Use deterministic code for all runtime behaviour, avionics calculations, replay and scoring. Keep AI out of the simulator and add no external AI frameworks or additional AI providers.

Follow the stages below for an engineering run. For a research, baseline or review request, deliver the requested stages and identify outstanding evidence or decisions. An approved run can resume from its recorded protocol after verifying its inputs.

## Establish the evidence and baseline

1. **Identify the target.** Pin manufacturer, model, hardware generation, options, installed configuration and exact software version. For mechanical devices mark software inapplicable. Resolve consequential ambiguities before making version-specific changes. Record unknowns and continue with independent work.
2. **Verify references.** Find original installation drawings, operating manuals, interface specifications, release notes and relevant images. Inspect the actual pages and figures, check applicability across revisions and reconcile conflicts. Keep variants separate. A simulator profile or demonstration screen cannot establish manufacturer behaviour.
3. **Register evidence and rights.** Follow the [evidence and validation protocol](references/validation.md) for provenance, uncertainty, licence checks and permitted use of documents, images, software, fonts and geographic data.
4. **Build a requirements matrix.** Link each functional and visual requirement to its source, evidence class, implementation status, case and measurement. Distinguish verified manufacturer behaviour, independently validated calculations, inferred behaviour and unimplemented functionality.
5. **Trace the installation.** Use the [Flightline implementation guide](references/implementation.md) to follow telemetry, clocks, controls, calculations, screens and 3D assets to each affected cockpit. Identify shared consumers, overrides, tests and gaps.
6. **Measure the baseline.** Split development, regression and reserved scenarios before viewing outcomes. Freeze inputs, capture repeatable traces, measurements and fixed screenshots of the deployed implementation for non-reserved cases, and record failures. For a new device document the absent baseline and measure the host cockpit and any existing fallback.
7. **Obtain human approval.** Present the matrix, measured baseline, uncertainty, case-specific targets, regression limits, selection rule, reserved coverage and finite iteration and resource limits. Obtain approval before candidate work. Freeze the approved protocol. While awaiting approval, limit work to research, inspection and baseline evidence.

## Improve within the approved limits

8. **Design in isolation.** Reproduce the baseline in an isolated checkout or standalone copy with separate outputs. Document the aircraft-independent instrument contract, configuration adapters and rollback path. Protect live files, Blender scenes and stable exports.
9. **Implement one candidate.** Connect a measured discrepancy to a hypothesis and the smallest testable change. Keep the Blender master authoritative for all 3D changes. Regenerate exports from it. Never patch an export in a way the master cannot reproduce.
10. **Run automated tests.** Replay the same functional, numerical and visual suites, affected aircraft regressions and integration checks for each candidate. Save raw results, screenshots, errors, exit status and costs. Explicitly identify any inapplicable or unmeasured checks.
11. **Analyse discrepancies.** Compare actual results with the reference and baseline by case. Locate the first differing tick, event, calculation or visual region. Check inputs, units, clock, adapter, capture and export before changing the model.
12. **Decide by the approved rules.** Reject runs with missing mandatory evidence, invalid telemetry or non-reproducible results. Reject candidates that breach hard gates or regression limits. Accept a candidate for validation only when all approved development criteria pass. Record the decision and evidence for each attempt. Use only development and regression results to rank eligible candidates.
13. **Iterate autonomously.** Repeat steps 9–12 within the approved budget, counting failures and retries. Stop on qualification, insufficient evidence, lack of justified changes or any limit. Preserve the baseline if none qualifies. Never loosen gates or inspect reserved results to guide a change.

## Validate and report

14. **Freeze the selection.** Record hashes of the selected code, configuration, data, master, exports, fixtures and test harness as applicable. Verify the frozen build before opening reserved evidence.
15. **Run reserved validation once.** Apply the agreed scenarios to the frozen selection under the approved protocol. A failed holdout ends the run. Retain the baseline and report the failure without trying another candidate. Any further tuning requires fresh reserved evidence and a newly approved protocol. Report missing validation explicitly.
16. **Deliver an engineering report** using the [report checklist](references/validation.md#engineering-report), including stopped and unsuccessful runs. Keep candidates isolated until integration is authorized. Verify the authorized installation against the frozen selection and rerun affected checks. Document changed behaviour, commands, assumptions and limits in `docs/` and applicable credits in `ATTRIBUTION.md`.

## Invocation

Open a new Codex chat in this project so it discovers `.agents/skills/avionics-simulation-engineer/`. Select the skill in the picker or type its name with the task.

`$avionics-simulation-engineer Audit the AS 33 Me navigation display and bezel controls. Identify the target hardware and software, compare with the Discus installation and propose acceptance criteria before changing anything.`

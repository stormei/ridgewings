# Evidence and validation protocol

## Source register and requirements

Assign each source an ID. Record title, publisher, official URL or permitted local identifier, retrieval date, revision, applicable hardware and software, page, figure or timecode, units, extraction method, uncertainty and hash when available. Check superseding releases. Record competing claims and the reason for any choice. Label unsupported values unknown.

Record the applicable licence or permission, terms link, attribution, and limits on access, analysis, copying, derivatives, caching, export and redistribution. Public visibility alone grants no reuse rights. Exclude a source from uses with unresolved rights. Keep restricted references out of builds, textures, shared reports and commits. Use original artwork, licensed components and lawful fixtures. Verify generated bundles and data caches for accidental inclusion.

Use stable IDs and one row per observable claim. Split a calculation, its display formatting and its placement when they have different evidence. Maintain two independent fields.

- **Basis** — Manufacturer-verified requires direct applicable documentation. Independently validated calculation requires a separate oracle, agreed domain and measured agreement. Inferred behaviour requires a stated rationale and uncertainty. Use unknown when none applies. Passing a mathematical check cannot identify a manufacturer's internal algorithm.
- **Coverage** — Record unimplemented, partial or implemented separately from test outcome. A documented feature can be absent. Identify placeholders, disabled functions and approximations. Never count an inert control or simulated demonstration value as working functionality.

| ID and installation | Requirement and condition | Source locator, basis, uncertainty | Coverage and owner | Case, role and evidence | Metric, unit and approved gate | Result |
| --- | --- | --- | --- | --- | --- | --- |
| Functional | Initial state, event, timing and expected transition/output | Manual section or independent oracle | Module or adapter | Replay ID and trace | Expected state, error or latency | Measured outcome |
| Visual | Part, pose, screen state and landmark | Drawing or registered image and scale | Master object or UI layer | View ID and capture | Dimension, travel, alignment or image error | Measured outcome |

## Reproduction and approval

Record the repository revision, relevant local changes, dependency and tool versions, exact commands, input hashes and output paths. Include aircraft, device instance, saved settings, power state, data cycle, initial conditions, warm-up, tick rate, ordered events, telemetry, seed if used, capture ticks and failure logs. Keep baseline and per-attempt artifacts separate.

Group related evidence by session, route, device or source before splitting it. Assign development cases for diagnosis, regression cases for preserving existing behaviour and reserved cases for final validation. Keep reserved values, screenshots, traces and scores inaccessible to tuning, including any reserved baseline. Record custody and prior exposure. Adjacent frames from one recording share provenance. If independent evidence is unavailable, propose narrower verification claims for approval and mark independent validation unavailable.

For each gate specify scenario, conditions, command, metric, units, direction, sample window or region, aggregation, minimum coverage, tolerance and rationale. Use reference precision, uncertainty and repeat measurements. Identify baseline exceptions, hard failures, permitted changes and tie-breaking order. Include replay and performance limits where relevant. Agree maximum attempts, total evaluations, elapsed time, compute, capture/storage and any download or spend limits. Reserve resources for final validation. Log failed trials and retries and stop before exceeding any ceiling. A changed protocol requires renewed approval.

## Automated comparisons

- **Functional** — Replay timestamped input and telemetry through production code. Assert state transitions, emitted commands, displayed values and actual control motion at defined ticks. Include wrong-mode actions, loss and restoration of power or data, pause, reset and instance isolation. Exercise actual browser picking and cockpit integration as well as headless dispatch.
- **Numerical** — Use independently derived analytic cases, permitted published examples or a separately implemented trusted reference. Avoid shared production helpers in expected values. Compare unrounded values and displayed rounding separately. Report signed residual (candidate minus reference), change from baseline, worst case and approved aggregate. Wrap angular differences to the shortest signed arc. Treat undefined bearings, invalid data and near-zero denominators explicitly. Replay identical inputs twice and at different render cadences to check determinism.
- **Visual** — Automate fixed captures of the native UI surface, matched close-up and pilot view. Pin camera pose, projection, viewport, pixel ratio, browser, GPU/backend, fonts, lighting, exposure, display brightness, tick and interaction state. Wait for agreed assets and map tiles. Fail mandatory captures on missing resources or timeout. Use fixed regions and preapproved masks, measure landmark displacement, changed-pixel fraction above a declared tolerance or contrast, and save difference images. Compare unchanged areas to the baseline and intended changes to traceable targets. Never auto-accept new golden images. Photo registration error and lighting limit accuracy claims. Use AI to locate and explain visible defects, with deterministic measurements for gates.
- **Integration and cost** — Compare the same trace across relevant adapters, viewer and running simulator. Measure frame or update time after warm-up on matched hardware with repeated samples. Separate instrument logic, drawing and GPU costs where measurable. Report missing measurements, pre-existing failures and unsupported environments.

## Engineering report

Include scope, device/version, entertainment-only status, approvals, source and rights register, matrix, architecture and interface changes, deployment paths, run manifest, evidence split and independence limits. Link permitted raw traces, matched captures, diffs, test output and replay commands. Report abbreviated runs with unexecuted phases clearly marked.

| Requirement and case | Metric and unit | Reference ± uncertainty | Baseline | Candidate | Signed residual | Change | Gate | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |

List hypotheses, exact changes and hashes, accepted and rejected trials with reasons, costs against limits, stop reason, frozen selection, reserved results, outstanding gaps and restoration path. Distinguish verified viewer, packaged asset and in-flight results. State whether the baseline was retained, the selection awaits authorization or integration was verified.

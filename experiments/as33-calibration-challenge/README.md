# AS 33 Es calibration challenge

Open [the standalone engineering report](report.html) for the plot, measurements and gate results. This experiment used the approved 18 m, 400 kg glide protocol and totaled nine engineering iterations. The working simulator and its aircraft assignments were preserved.

The `calibration` directory is a standalone experimental directory. Its frozen test input files came from Flightline HEAD `1bfcac454e06b6aef47368d6d1f5c2b7b74f123e` and the then-current working tree. The local Node 22.23.5 dependency copies were taken from the lockfile installation. [Input hashes and selection](calibration/evidence/selection.json)

## Reproduction

Keep the recorded evidence intact by using a fresh copy of the calibration input directory without its `evidence` output. Copy or install the dependencies from the recorded lockfile. The original model is unnecessary for replaying the existing `initial.xml`. The preparation script and separate seed manifest are for auditing the perturbation after selection.

1. From the fresh calibration directory, run `node calibrate-initial.mjs` inside the read-deny profile. The initial phase completes eight candidates and leaves the best glide speed below the approved band.
2. Copy the resulting `evidence/selection.json` to `evidence/least-squares-phase.json` before resuming. Run `node calibrate.mjs --resume` under the same profile. It chooses the next proposal from the measured trials.
3. After selection, run `node validate.mjs` with the frozen reserved-speed harness. It reruns the polar and both regression tests before executing the altitude-loss check.
4. From the parent directory, run `node make-report.mjs` to produce the standalone HTML from the recorded layout.

The recorded macOS profile uses absolute paths. Rebase only its path restrictions if replaying elsewhere and verify the original XML, known copies and manifest cannot be read before running the optimizer. The first, broader profile prevented Node startup and produced no calibration evaluations. The successful profile blocked reads of the stable model, prior copies and manifest while the calibration process ran without network access. The same Codex conversation designed the two phases, so the report classifies the experiment as a controlled recovery test. [Isolation profile](isolation.sb) · [Read-denial probes](isolation-check.txt)

Each candidate directory holds the exact model XML, the full JSBSim sweep, Es and Me TAP outputs, process stderr and the assessment used for selection. The assessments exclude the reserved comparison points. The four reserved speeds were scored only after selection, using the same manufacturer curve and an unchanged secondary altitude-loss harness. [Candidate history](calibration/evidence/history.json) · [Final validation](calibration/evidence/validation/results.json)

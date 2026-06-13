# AgentWright Trace Report

## Run Summary

- Run: run_2
- Schema: 0.0.2
- Agent: medium-game-generator-circuit-runner
- Adapter: medium-game-generator-circuit-runner
- Status: passed
- Summary: passed

## Artifacts

- circuit-runner.html (html, model) at docs\experiments\v002-medium-games\artifacts\circuit-runner.html; sha256=febeaca28d87d5949adbfe6c948c99ce8ef7e4e09b7d5aadd1a6190303eef2d8; size=7151
- circuit-runner.fixed.html (html, manual_fix) at docs\experiments\v002-medium-games\artifacts\circuit-runner.fixed.html; sha256=d2c5b9574213e7968d16ffb00caf88c450936de46b8e331a4ef056e7387da19e; size=7303

## Validation Results

- html.syntax on artifact:artifact_circuit-runner_draft -> passed; evidence=evidence_artifact_circuit-runner_draft_validation_draft_syntax; HTML inline script syntax passed for 1 script block(s).
- html.contains_canvas on artifact:artifact_circuit-runner_draft -> passed; evidence=evidence_artifact_circuit-runner_draft_validation_draft_canvas; HTML contains a canvas element.
- html.contains_script on artifact:artifact_circuit-runner_draft -> passed; evidence=evidence_artifact_circuit-runner_draft_validation_draft_script; HTML contains a script element.
- html.syntax on artifact:artifact_circuit-runner_fixed -> passed; evidence=evidence_artifact_circuit-runner_fixed_validation_fixed_syntax; HTML inline script syntax passed for 1 script block(s).
- html.contains_canvas on artifact:artifact_circuit-runner_fixed -> passed; evidence=evidence_artifact_circuit-runner_fixed_validation_fixed_canvas; HTML contains a canvas element.
- html.contains_script on artifact:artifact_circuit-runner_fixed -> passed; evidence=evidence_artifact_circuit-runner_fixed_validation_fixed_script; HTML contains a script element.
- html.contains_controls_text on artifact:artifact_circuit-runner_fixed -> passed; evidence=evidence_artifact_circuit-runner_fixed_validation_fixed_controls; HTML exposes goal or controls text.
- game.has_stateful_loop on artifact:artifact_circuit-runner_fixed -> passed; evidence=evidence_artifact_circuit-runner_fixed_validation_fixed_medium_loop; Game has a stateful update/draw loop with player action.
- game.has_win_loss on artifact:artifact_circuit-runner_fixed -> passed; evidence=evidence_artifact_circuit-runner_fixed_validation_fixed_win_loss; Game exposes victory, failure, level completion, and restart states.
- game.has_progression_systems on artifact:artifact_circuit-runner_fixed -> passed; evidence=evidence_artifact_circuit-runner_fixed_validation_fixed_progression; Game includes level, health, energy, cargo, timer, and objective progression.
- game.has_unique_gameplay on artifact:artifact_circuit-runner_fixed -> passed; evidence=evidence_artifact_circuit-runner_fixed_validation_fixed_unique_gameplay; Game has a distinct gameplay signature instead of sharing only a themed template.

## Evidence Bundles

- html.syntax (validation_result); targets=validation:validation_draft_syntax: HTML inline script syntax passed for 1 script block(s).
- html.contains_canvas (validation_result); targets=validation:validation_draft_canvas: HTML contains a canvas element.
- html.contains_script (validation_result); targets=validation:validation_draft_script: HTML contains a script element.
- Circuit Runner playtest note (manual_note); targets=feedback:feedback_circuit-runner_hud: HUD needs explicit objective and controls text before release.
- html.syntax (validation_result); targets=validation:validation_fixed_syntax: HTML inline script syntax passed for 1 script block(s).
- html.contains_canvas (validation_result); targets=validation:validation_fixed_canvas: HTML contains a canvas element.
- html.contains_script (validation_result); targets=validation:validation_fixed_script: HTML contains a script element.
- html.contains_controls_text (validation_result); targets=validation:validation_fixed_controls: HTML exposes goal or controls text.
- game.has_stateful_loop (validation_result); targets=validation:validation_fixed_medium_loop: Game has a stateful update/draw loop with player action.
- game.has_win_loss (validation_result); targets=validation:validation_fixed_win_loss: Game exposes victory, failure, level completion, and restart states.
- game.has_progression_systems (validation_result); targets=validation:validation_fixed_progression: Game includes level, health, energy, cargo, timer, and objective progression.
- game.has_unique_gameplay (validation_result); targets=validation:validation_fixed_unique_gameplay: Game has a distinct gameplay signature instead of sharing only a themed template.

## Feedback Lifecycle

- HUD needs explicit objective and controls text before release. [major] status=closed; decision=fix_now; regression=Circuit Runner exposes objective and controls (passed); resolution=Fixed artifact exposes objective and controls in HUD text.

## Regression Tests

- Circuit Runner exposes objective and controls in scripts/run-v002-medium-games.mjs: passed; validation=validation_fixed_controls; evidence=evidence_artifact_circuit-runner_fixed_validation_fixed_controls

## Final Decision

- final_answer:decision_circuit-runner_final -> committed

## Open Blockers

- None


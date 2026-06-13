# AgentWright Trace Report

## Run Summary

- Run: run_10
- Schema: 0.0.2
- Agent: medium-game-generator-trainyard-tactician
- Adapter: medium-game-generator-trainyard-tactician
- Status: passed
- Summary: passed

## Artifacts

- trainyard-tactician.html (html, model) at docs\experiments\v002-medium-games\artifacts\trainyard-tactician.html; sha256=2d7259a38682ccbc3ed783a7dbecc0921d69b96754107fe7588045b0a1b91964; size=7318
- trainyard-tactician.fixed.html (html, manual_fix) at docs\experiments\v002-medium-games\artifacts\trainyard-tactician.fixed.html; sha256=9a8f595b3a93b22e6c15df968993020540f0b4815bfa1212526d002d08c4981d; size=7469

## Validation Results

- html.syntax on artifact:artifact_trainyard-tactician_draft -> passed; evidence=evidence_artifact_trainyard-tactician_draft_validation_draft_syntax; HTML inline script syntax passed for 1 script block(s).
- html.contains_canvas on artifact:artifact_trainyard-tactician_draft -> passed; evidence=evidence_artifact_trainyard-tactician_draft_validation_draft_canvas; HTML contains a canvas element.
- html.contains_script on artifact:artifact_trainyard-tactician_draft -> passed; evidence=evidence_artifact_trainyard-tactician_draft_validation_draft_script; HTML contains a script element.
- html.syntax on artifact:artifact_trainyard-tactician_fixed -> passed; evidence=evidence_artifact_trainyard-tactician_fixed_validation_fixed_syntax; HTML inline script syntax passed for 1 script block(s).
- html.contains_canvas on artifact:artifact_trainyard-tactician_fixed -> passed; evidence=evidence_artifact_trainyard-tactician_fixed_validation_fixed_canvas; HTML contains a canvas element.
- html.contains_script on artifact:artifact_trainyard-tactician_fixed -> passed; evidence=evidence_artifact_trainyard-tactician_fixed_validation_fixed_script; HTML contains a script element.
- html.contains_controls_text on artifact:artifact_trainyard-tactician_fixed -> passed; evidence=evidence_artifact_trainyard-tactician_fixed_validation_fixed_controls; HTML exposes goal or controls text.
- game.has_stateful_loop on artifact:artifact_trainyard-tactician_fixed -> passed; evidence=evidence_artifact_trainyard-tactician_fixed_validation_fixed_medium_loop; Game has a stateful update/draw loop with player action.
- game.has_win_loss on artifact:artifact_trainyard-tactician_fixed -> passed; evidence=evidence_artifact_trainyard-tactician_fixed_validation_fixed_win_loss; Game exposes victory, failure, level completion, and restart states.
- game.has_progression_systems on artifact:artifact_trainyard-tactician_fixed -> passed; evidence=evidence_artifact_trainyard-tactician_fixed_validation_fixed_progression; Game includes level, health, energy, cargo, timer, and objective progression.
- game.has_unique_gameplay on artifact:artifact_trainyard-tactician_fixed -> passed; evidence=evidence_artifact_trainyard-tactician_fixed_validation_fixed_unique_gameplay; Game has a distinct gameplay signature instead of sharing only a themed template.

## Evidence Bundles

- html.syntax (validation_result); targets=validation:validation_draft_syntax: HTML inline script syntax passed for 1 script block(s).
- html.contains_canvas (validation_result); targets=validation:validation_draft_canvas: HTML contains a canvas element.
- html.contains_script (validation_result); targets=validation:validation_draft_script: HTML contains a script element.
- Trainyard Tactician playtest note (manual_note); targets=feedback:feedback_trainyard-tactician_hud: HUD needs explicit objective and controls text before release.
- html.syntax (validation_result); targets=validation:validation_fixed_syntax: HTML inline script syntax passed for 1 script block(s).
- html.contains_canvas (validation_result); targets=validation:validation_fixed_canvas: HTML contains a canvas element.
- html.contains_script (validation_result); targets=validation:validation_fixed_script: HTML contains a script element.
- html.contains_controls_text (validation_result); targets=validation:validation_fixed_controls: HTML exposes goal or controls text.
- game.has_stateful_loop (validation_result); targets=validation:validation_fixed_medium_loop: Game has a stateful update/draw loop with player action.
- game.has_win_loss (validation_result); targets=validation:validation_fixed_win_loss: Game exposes victory, failure, level completion, and restart states.
- game.has_progression_systems (validation_result); targets=validation:validation_fixed_progression: Game includes level, health, energy, cargo, timer, and objective progression.
- game.has_unique_gameplay (validation_result); targets=validation:validation_fixed_unique_gameplay: Game has a distinct gameplay signature instead of sharing only a themed template.

## Feedback Lifecycle

- HUD needs explicit objective and controls text before release. [major] status=closed; decision=fix_now; regression=Trainyard Tactician exposes objective and controls (passed); resolution=Fixed artifact exposes objective and controls in HUD text.

## Regression Tests

- Trainyard Tactician exposes objective and controls in scripts/run-v002-medium-games.mjs: passed; validation=validation_fixed_controls; evidence=evidence_artifact_trainyard-tactician_fixed_validation_fixed_controls

## Final Decision

- final_answer:decision_trainyard-tactician_final -> committed

## Open Blockers

- None


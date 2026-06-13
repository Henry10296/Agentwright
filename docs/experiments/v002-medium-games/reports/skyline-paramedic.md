# AgentWright Trace Report

## Run Summary

- Run: run_8
- Schema: 0.0.2
- Agent: medium-game-generator-skyline-paramedic
- Adapter: medium-game-generator-skyline-paramedic
- Status: passed
- Summary: passed

## Artifacts

- skyline-paramedic.html (html, model) at docs\experiments\v002-medium-games\artifacts\skyline-paramedic.html; sha256=88cb00d4e1790bb752c4d16581fbbc0417a0c70b8f676c8ff12a37bf4bb4d4dd; size=7266
- skyline-paramedic.fixed.html (html, manual_fix) at docs\experiments\v002-medium-games\artifacts\skyline-paramedic.fixed.html; sha256=88f42960e7c51468706a778fcae27c7ef3900ce42f669cbd68b94760ca276383; size=7415

## Validation Results

- html.syntax on artifact:artifact_skyline-paramedic_draft -> passed; evidence=evidence_artifact_skyline-paramedic_draft_validation_draft_syntax; HTML inline script syntax passed for 1 script block(s).
- html.contains_canvas on artifact:artifact_skyline-paramedic_draft -> passed; evidence=evidence_artifact_skyline-paramedic_draft_validation_draft_canvas; HTML contains a canvas element.
- html.contains_script on artifact:artifact_skyline-paramedic_draft -> passed; evidence=evidence_artifact_skyline-paramedic_draft_validation_draft_script; HTML contains a script element.
- html.syntax on artifact:artifact_skyline-paramedic_fixed -> passed; evidence=evidence_artifact_skyline-paramedic_fixed_validation_fixed_syntax; HTML inline script syntax passed for 1 script block(s).
- html.contains_canvas on artifact:artifact_skyline-paramedic_fixed -> passed; evidence=evidence_artifact_skyline-paramedic_fixed_validation_fixed_canvas; HTML contains a canvas element.
- html.contains_script on artifact:artifact_skyline-paramedic_fixed -> passed; evidence=evidence_artifact_skyline-paramedic_fixed_validation_fixed_script; HTML contains a script element.
- html.contains_controls_text on artifact:artifact_skyline-paramedic_fixed -> passed; evidence=evidence_artifact_skyline-paramedic_fixed_validation_fixed_controls; HTML exposes goal or controls text.
- game.has_stateful_loop on artifact:artifact_skyline-paramedic_fixed -> passed; evidence=evidence_artifact_skyline-paramedic_fixed_validation_fixed_medium_loop; Game has a stateful update/draw loop with player action.
- game.has_win_loss on artifact:artifact_skyline-paramedic_fixed -> passed; evidence=evidence_artifact_skyline-paramedic_fixed_validation_fixed_win_loss; Game exposes victory, failure, level completion, and restart states.
- game.has_progression_systems on artifact:artifact_skyline-paramedic_fixed -> passed; evidence=evidence_artifact_skyline-paramedic_fixed_validation_fixed_progression; Game includes level, health, energy, cargo, timer, and objective progression.
- game.has_unique_gameplay on artifact:artifact_skyline-paramedic_fixed -> passed; evidence=evidence_artifact_skyline-paramedic_fixed_validation_fixed_unique_gameplay; Game has a distinct gameplay signature instead of sharing only a themed template.

## Evidence Bundles

- html.syntax (validation_result); targets=validation:validation_draft_syntax: HTML inline script syntax passed for 1 script block(s).
- html.contains_canvas (validation_result); targets=validation:validation_draft_canvas: HTML contains a canvas element.
- html.contains_script (validation_result); targets=validation:validation_draft_script: HTML contains a script element.
- Skyline Paramedic playtest note (manual_note); targets=feedback:feedback_skyline-paramedic_hud: HUD needs explicit objective and controls text before release.
- html.syntax (validation_result); targets=validation:validation_fixed_syntax: HTML inline script syntax passed for 1 script block(s).
- html.contains_canvas (validation_result); targets=validation:validation_fixed_canvas: HTML contains a canvas element.
- html.contains_script (validation_result); targets=validation:validation_fixed_script: HTML contains a script element.
- html.contains_controls_text (validation_result); targets=validation:validation_fixed_controls: HTML exposes goal or controls text.
- game.has_stateful_loop (validation_result); targets=validation:validation_fixed_medium_loop: Game has a stateful update/draw loop with player action.
- game.has_win_loss (validation_result); targets=validation:validation_fixed_win_loss: Game exposes victory, failure, level completion, and restart states.
- game.has_progression_systems (validation_result); targets=validation:validation_fixed_progression: Game includes level, health, energy, cargo, timer, and objective progression.
- game.has_unique_gameplay (validation_result); targets=validation:validation_fixed_unique_gameplay: Game has a distinct gameplay signature instead of sharing only a themed template.

## Feedback Lifecycle

- HUD needs explicit objective and controls text before release. [major] status=closed; decision=fix_now; regression=Skyline Paramedic exposes objective and controls (passed); resolution=Fixed artifact exposes objective and controls in HUD text.

## Regression Tests

- Skyline Paramedic exposes objective and controls in scripts/run-v002-medium-games.mjs: passed; validation=validation_fixed_controls; evidence=evidence_artifact_skyline-paramedic_fixed_validation_fixed_controls

## Final Decision

- final_answer:decision_skyline-paramedic_final -> committed

## Open Blockers

- None


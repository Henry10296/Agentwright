# AgentWright Trace Report

## Run Summary

- Run: run_3
- Schema: 0.0.2
- Agent: medium-game-generator-garden-guardian
- Adapter: medium-game-generator-garden-guardian
- Status: passed
- Summary: passed

## Artifacts

- garden-guardian.html (html, model) at docs\experiments\v002-medium-games\artifacts\garden-guardian.html; sha256=a5342e08856c4dd31f8e96a29c165d8efe5f6a128a18a4917139159f8630c1f6; size=7487
- garden-guardian.fixed.html (html, manual_fix) at docs\experiments\v002-medium-games\artifacts\garden-guardian.fixed.html; sha256=9c9bcb5054a9e9d93cf06ff6b53649e2441d4276197e38301da143d7dfcb0992; size=7647

## Validation Results

- html.syntax on artifact:artifact_garden-guardian_draft -> passed; evidence=evidence_artifact_garden-guardian_draft_validation_draft_syntax; HTML inline script syntax passed for 1 script block(s).
- html.contains_canvas on artifact:artifact_garden-guardian_draft -> passed; evidence=evidence_artifact_garden-guardian_draft_validation_draft_canvas; HTML contains a canvas element.
- html.contains_script on artifact:artifact_garden-guardian_draft -> passed; evidence=evidence_artifact_garden-guardian_draft_validation_draft_script; HTML contains a script element.
- html.syntax on artifact:artifact_garden-guardian_fixed -> passed; evidence=evidence_artifact_garden-guardian_fixed_validation_fixed_syntax; HTML inline script syntax passed for 1 script block(s).
- html.contains_canvas on artifact:artifact_garden-guardian_fixed -> passed; evidence=evidence_artifact_garden-guardian_fixed_validation_fixed_canvas; HTML contains a canvas element.
- html.contains_script on artifact:artifact_garden-guardian_fixed -> passed; evidence=evidence_artifact_garden-guardian_fixed_validation_fixed_script; HTML contains a script element.
- html.contains_controls_text on artifact:artifact_garden-guardian_fixed -> passed; evidence=evidence_artifact_garden-guardian_fixed_validation_fixed_controls; HTML exposes goal or controls text.
- game.has_stateful_loop on artifact:artifact_garden-guardian_fixed -> passed; evidence=evidence_artifact_garden-guardian_fixed_validation_fixed_medium_loop; Game has a stateful update/draw loop with player action.
- game.has_win_loss on artifact:artifact_garden-guardian_fixed -> passed; evidence=evidence_artifact_garden-guardian_fixed_validation_fixed_win_loss; Game exposes victory, failure, level completion, and restart states.
- game.has_progression_systems on artifact:artifact_garden-guardian_fixed -> passed; evidence=evidence_artifact_garden-guardian_fixed_validation_fixed_progression; Game includes level, health, energy, cargo, timer, and objective progression.
- game.has_unique_gameplay on artifact:artifact_garden-guardian_fixed -> passed; evidence=evidence_artifact_garden-guardian_fixed_validation_fixed_unique_gameplay; Game has a distinct gameplay signature instead of sharing only a themed template.

## Evidence Bundles

- html.syntax (validation_result); targets=validation:validation_draft_syntax: HTML inline script syntax passed for 1 script block(s).
- html.contains_canvas (validation_result); targets=validation:validation_draft_canvas: HTML contains a canvas element.
- html.contains_script (validation_result); targets=validation:validation_draft_script: HTML contains a script element.
- Garden Guardian playtest note (manual_note); targets=feedback:feedback_garden-guardian_hud: HUD needs explicit objective and controls text before release.
- html.syntax (validation_result); targets=validation:validation_fixed_syntax: HTML inline script syntax passed for 1 script block(s).
- html.contains_canvas (validation_result); targets=validation:validation_fixed_canvas: HTML contains a canvas element.
- html.contains_script (validation_result); targets=validation:validation_fixed_script: HTML contains a script element.
- html.contains_controls_text (validation_result); targets=validation:validation_fixed_controls: HTML exposes goal or controls text.
- game.has_stateful_loop (validation_result); targets=validation:validation_fixed_medium_loop: Game has a stateful update/draw loop with player action.
- game.has_win_loss (validation_result); targets=validation:validation_fixed_win_loss: Game exposes victory, failure, level completion, and restart states.
- game.has_progression_systems (validation_result); targets=validation:validation_fixed_progression: Game includes level, health, energy, cargo, timer, and objective progression.
- game.has_unique_gameplay (validation_result); targets=validation:validation_fixed_unique_gameplay: Game has a distinct gameplay signature instead of sharing only a themed template.

## Feedback Lifecycle

- HUD needs explicit objective and controls text before release. [major] status=closed; decision=fix_now; regression=Garden Guardian exposes objective and controls (passed); resolution=Fixed artifact exposes objective and controls in HUD text.

## Regression Tests

- Garden Guardian exposes objective and controls in scripts/run-v002-medium-games.mjs: passed; validation=validation_fixed_controls; evidence=evidence_artifact_garden-guardian_fixed_validation_fixed_controls

## Final Decision

- final_answer:decision_garden-guardian_final -> committed

## Open Blockers

- None


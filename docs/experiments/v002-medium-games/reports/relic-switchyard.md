# AgentWright Trace Report

## Run Summary

- Run: run_7
- Schema: 0.0.2
- Agent: medium-game-generator-relic-switchyard
- Adapter: medium-game-generator-relic-switchyard
- Status: passed
- Summary: passed

## Artifacts

- relic-switchyard.html (html, model) at docs\experiments\v002-medium-games\artifacts\relic-switchyard.html; sha256=a3778a48f7d29be8bd5d14f1f19b346d26899f999bba8d9cde236646dbeee893; size=7042
- relic-switchyard.fixed.html (html, manual_fix) at docs\experiments\v002-medium-games\artifacts\relic-switchyard.fixed.html; sha256=b4ecadecd480c1d1be75689a84047742234eed53fb9aa7d3c1cf38b397a054e2; size=7192

## Validation Results

- html.syntax on artifact:artifact_relic-switchyard_draft -> passed; evidence=evidence_artifact_relic-switchyard_draft_validation_draft_syntax; HTML inline script syntax passed for 1 script block(s).
- html.contains_canvas on artifact:artifact_relic-switchyard_draft -> passed; evidence=evidence_artifact_relic-switchyard_draft_validation_draft_canvas; HTML contains a canvas element.
- html.contains_script on artifact:artifact_relic-switchyard_draft -> passed; evidence=evidence_artifact_relic-switchyard_draft_validation_draft_script; HTML contains a script element.
- html.syntax on artifact:artifact_relic-switchyard_fixed -> passed; evidence=evidence_artifact_relic-switchyard_fixed_validation_fixed_syntax; HTML inline script syntax passed for 1 script block(s).
- html.contains_canvas on artifact:artifact_relic-switchyard_fixed -> passed; evidence=evidence_artifact_relic-switchyard_fixed_validation_fixed_canvas; HTML contains a canvas element.
- html.contains_script on artifact:artifact_relic-switchyard_fixed -> passed; evidence=evidence_artifact_relic-switchyard_fixed_validation_fixed_script; HTML contains a script element.
- html.contains_controls_text on artifact:artifact_relic-switchyard_fixed -> passed; evidence=evidence_artifact_relic-switchyard_fixed_validation_fixed_controls; HTML exposes goal or controls text.
- game.has_stateful_loop on artifact:artifact_relic-switchyard_fixed -> passed; evidence=evidence_artifact_relic-switchyard_fixed_validation_fixed_medium_loop; Game has a stateful update/draw loop with player action.
- game.has_win_loss on artifact:artifact_relic-switchyard_fixed -> passed; evidence=evidence_artifact_relic-switchyard_fixed_validation_fixed_win_loss; Game exposes victory, failure, level completion, and restart states.
- game.has_progression_systems on artifact:artifact_relic-switchyard_fixed -> passed; evidence=evidence_artifact_relic-switchyard_fixed_validation_fixed_progression; Game includes level, health, energy, cargo, timer, and objective progression.
- game.has_unique_gameplay on artifact:artifact_relic-switchyard_fixed -> passed; evidence=evidence_artifact_relic-switchyard_fixed_validation_fixed_unique_gameplay; Game has a distinct gameplay signature instead of sharing only a themed template.

## Evidence Bundles

- html.syntax (validation_result); targets=validation:validation_draft_syntax: HTML inline script syntax passed for 1 script block(s).
- html.contains_canvas (validation_result); targets=validation:validation_draft_canvas: HTML contains a canvas element.
- html.contains_script (validation_result); targets=validation:validation_draft_script: HTML contains a script element.
- Relic Switchyard playtest note (manual_note); targets=feedback:feedback_relic-switchyard_hud: HUD needs explicit objective and controls text before release.
- html.syntax (validation_result); targets=validation:validation_fixed_syntax: HTML inline script syntax passed for 1 script block(s).
- html.contains_canvas (validation_result); targets=validation:validation_fixed_canvas: HTML contains a canvas element.
- html.contains_script (validation_result); targets=validation:validation_fixed_script: HTML contains a script element.
- html.contains_controls_text (validation_result); targets=validation:validation_fixed_controls: HTML exposes goal or controls text.
- game.has_stateful_loop (validation_result); targets=validation:validation_fixed_medium_loop: Game has a stateful update/draw loop with player action.
- game.has_win_loss (validation_result); targets=validation:validation_fixed_win_loss: Game exposes victory, failure, level completion, and restart states.
- game.has_progression_systems (validation_result); targets=validation:validation_fixed_progression: Game includes level, health, energy, cargo, timer, and objective progression.
- game.has_unique_gameplay (validation_result); targets=validation:validation_fixed_unique_gameplay: Game has a distinct gameplay signature instead of sharing only a themed template.

## Feedback Lifecycle

- HUD needs explicit objective and controls text before release. [major] status=closed; decision=fix_now; regression=Relic Switchyard exposes objective and controls (passed); resolution=Fixed artifact exposes objective and controls in HUD text.

## Regression Tests

- Relic Switchyard exposes objective and controls in scripts/run-v002-medium-games.mjs: passed; validation=validation_fixed_controls; evidence=evidence_artifact_relic-switchyard_fixed_validation_fixed_controls

## Final Decision

- final_answer:decision_relic-switchyard_final -> committed

## Open Blockers

- None


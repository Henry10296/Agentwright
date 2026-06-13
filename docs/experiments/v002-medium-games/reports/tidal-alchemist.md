# AgentWright Trace Report

## Run Summary

- Run: run_9
- Schema: 0.0.2
- Agent: medium-game-generator-tidal-alchemist
- Adapter: medium-game-generator-tidal-alchemist
- Status: passed
- Summary: passed

## Artifacts

- tidal-alchemist.html (html, model) at docs\experiments\v002-medium-games\artifacts\tidal-alchemist.html; sha256=6f106ffbd926d74cade334b73a5e218a38536637ea0972a1d671ff390af84271; size=6914
- tidal-alchemist.fixed.html (html, manual_fix) at docs\experiments\v002-medium-games\artifacts\tidal-alchemist.fixed.html; sha256=5ab9b17f4c7ee551b9dafa0c69d839e9fdfca11e777218b84c153758f7a1af85; size=7063

## Validation Results

- html.syntax on artifact:artifact_tidal-alchemist_draft -> passed; evidence=evidence_artifact_tidal-alchemist_draft_validation_draft_syntax; HTML inline script syntax passed for 1 script block(s).
- html.contains_canvas on artifact:artifact_tidal-alchemist_draft -> passed; evidence=evidence_artifact_tidal-alchemist_draft_validation_draft_canvas; HTML contains a canvas element.
- html.contains_script on artifact:artifact_tidal-alchemist_draft -> passed; evidence=evidence_artifact_tidal-alchemist_draft_validation_draft_script; HTML contains a script element.
- html.syntax on artifact:artifact_tidal-alchemist_fixed -> passed; evidence=evidence_artifact_tidal-alchemist_fixed_validation_fixed_syntax; HTML inline script syntax passed for 1 script block(s).
- html.contains_canvas on artifact:artifact_tidal-alchemist_fixed -> passed; evidence=evidence_artifact_tidal-alchemist_fixed_validation_fixed_canvas; HTML contains a canvas element.
- html.contains_script on artifact:artifact_tidal-alchemist_fixed -> passed; evidence=evidence_artifact_tidal-alchemist_fixed_validation_fixed_script; HTML contains a script element.
- html.contains_controls_text on artifact:artifact_tidal-alchemist_fixed -> passed; evidence=evidence_artifact_tidal-alchemist_fixed_validation_fixed_controls; HTML exposes goal or controls text.
- game.has_stateful_loop on artifact:artifact_tidal-alchemist_fixed -> passed; evidence=evidence_artifact_tidal-alchemist_fixed_validation_fixed_medium_loop; Game has a stateful update/draw loop with player action.
- game.has_win_loss on artifact:artifact_tidal-alchemist_fixed -> passed; evidence=evidence_artifact_tidal-alchemist_fixed_validation_fixed_win_loss; Game exposes victory, failure, level completion, and restart states.
- game.has_progression_systems on artifact:artifact_tidal-alchemist_fixed -> passed; evidence=evidence_artifact_tidal-alchemist_fixed_validation_fixed_progression; Game includes level, health, energy, cargo, timer, and objective progression.
- game.has_unique_gameplay on artifact:artifact_tidal-alchemist_fixed -> passed; evidence=evidence_artifact_tidal-alchemist_fixed_validation_fixed_unique_gameplay; Game has a distinct gameplay signature instead of sharing only a themed template.

## Evidence Bundles

- html.syntax (validation_result); targets=validation:validation_draft_syntax: HTML inline script syntax passed for 1 script block(s).
- html.contains_canvas (validation_result); targets=validation:validation_draft_canvas: HTML contains a canvas element.
- html.contains_script (validation_result); targets=validation:validation_draft_script: HTML contains a script element.
- Tidal Alchemist playtest note (manual_note); targets=feedback:feedback_tidal-alchemist_hud: HUD needs explicit objective and controls text before release.
- html.syntax (validation_result); targets=validation:validation_fixed_syntax: HTML inline script syntax passed for 1 script block(s).
- html.contains_canvas (validation_result); targets=validation:validation_fixed_canvas: HTML contains a canvas element.
- html.contains_script (validation_result); targets=validation:validation_fixed_script: HTML contains a script element.
- html.contains_controls_text (validation_result); targets=validation:validation_fixed_controls: HTML exposes goal or controls text.
- game.has_stateful_loop (validation_result); targets=validation:validation_fixed_medium_loop: Game has a stateful update/draw loop with player action.
- game.has_win_loss (validation_result); targets=validation:validation_fixed_win_loss: Game exposes victory, failure, level completion, and restart states.
- game.has_progression_systems (validation_result); targets=validation:validation_fixed_progression: Game includes level, health, energy, cargo, timer, and objective progression.
- game.has_unique_gameplay (validation_result); targets=validation:validation_fixed_unique_gameplay: Game has a distinct gameplay signature instead of sharing only a themed template.

## Feedback Lifecycle

- HUD needs explicit objective and controls text before release. [major] status=closed; decision=fix_now; regression=Tidal Alchemist exposes objective and controls (passed); resolution=Fixed artifact exposes objective and controls in HUD text.

## Regression Tests

- Tidal Alchemist exposes objective and controls in scripts/run-v002-medium-games.mjs: passed; validation=validation_fixed_controls; evidence=evidence_artifact_tidal-alchemist_fixed_validation_fixed_controls

## Final Decision

- final_answer:decision_tidal-alchemist_final -> committed

## Open Blockers

- None


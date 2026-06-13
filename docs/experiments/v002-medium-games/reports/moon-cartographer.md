# AgentWright Trace Report

## Run Summary

- Run: run_5
- Schema: 0.0.2
- Agent: medium-game-generator-moon-cartographer
- Adapter: medium-game-generator-moon-cartographer
- Status: passed
- Summary: passed

## Artifacts

- moon-cartographer.html (html, model) at docs\experiments\v002-medium-games\artifacts\moon-cartographer.html; sha256=dc59eb51537544707bc0ab3cf096eeed139e8fde9f39a289f7c2adb0c8a2aff8; size=7106
- moon-cartographer.fixed.html (html, manual_fix) at docs\experiments\v002-medium-games\artifacts\moon-cartographer.fixed.html; sha256=a0faafb0d006cc4e255030a415bf87228f74b5cbb73654a53b2ce2bb0cb08836; size=7254

## Validation Results

- html.syntax on artifact:artifact_moon-cartographer_draft -> passed; evidence=evidence_artifact_moon-cartographer_draft_validation_draft_syntax; HTML inline script syntax passed for 1 script block(s).
- html.contains_canvas on artifact:artifact_moon-cartographer_draft -> passed; evidence=evidence_artifact_moon-cartographer_draft_validation_draft_canvas; HTML contains a canvas element.
- html.contains_script on artifact:artifact_moon-cartographer_draft -> passed; evidence=evidence_artifact_moon-cartographer_draft_validation_draft_script; HTML contains a script element.
- html.syntax on artifact:artifact_moon-cartographer_fixed -> passed; evidence=evidence_artifact_moon-cartographer_fixed_validation_fixed_syntax; HTML inline script syntax passed for 1 script block(s).
- html.contains_canvas on artifact:artifact_moon-cartographer_fixed -> passed; evidence=evidence_artifact_moon-cartographer_fixed_validation_fixed_canvas; HTML contains a canvas element.
- html.contains_script on artifact:artifact_moon-cartographer_fixed -> passed; evidence=evidence_artifact_moon-cartographer_fixed_validation_fixed_script; HTML contains a script element.
- html.contains_controls_text on artifact:artifact_moon-cartographer_fixed -> passed; evidence=evidence_artifact_moon-cartographer_fixed_validation_fixed_controls; HTML exposes goal or controls text.
- game.has_stateful_loop on artifact:artifact_moon-cartographer_fixed -> passed; evidence=evidence_artifact_moon-cartographer_fixed_validation_fixed_medium_loop; Game has a stateful update/draw loop with player action.
- game.has_win_loss on artifact:artifact_moon-cartographer_fixed -> passed; evidence=evidence_artifact_moon-cartographer_fixed_validation_fixed_win_loss; Game exposes victory, failure, level completion, and restart states.
- game.has_progression_systems on artifact:artifact_moon-cartographer_fixed -> passed; evidence=evidence_artifact_moon-cartographer_fixed_validation_fixed_progression; Game includes level, health, energy, cargo, timer, and objective progression.
- game.has_unique_gameplay on artifact:artifact_moon-cartographer_fixed -> passed; evidence=evidence_artifact_moon-cartographer_fixed_validation_fixed_unique_gameplay; Game has a distinct gameplay signature instead of sharing only a themed template.

## Evidence Bundles

- html.syntax (validation_result); targets=validation:validation_draft_syntax: HTML inline script syntax passed for 1 script block(s).
- html.contains_canvas (validation_result); targets=validation:validation_draft_canvas: HTML contains a canvas element.
- html.contains_script (validation_result); targets=validation:validation_draft_script: HTML contains a script element.
- Moon Cartographer playtest note (manual_note); targets=feedback:feedback_moon-cartographer_hud: HUD needs explicit objective and controls text before release.
- html.syntax (validation_result); targets=validation:validation_fixed_syntax: HTML inline script syntax passed for 1 script block(s).
- html.contains_canvas (validation_result); targets=validation:validation_fixed_canvas: HTML contains a canvas element.
- html.contains_script (validation_result); targets=validation:validation_fixed_script: HTML contains a script element.
- html.contains_controls_text (validation_result); targets=validation:validation_fixed_controls: HTML exposes goal or controls text.
- game.has_stateful_loop (validation_result); targets=validation:validation_fixed_medium_loop: Game has a stateful update/draw loop with player action.
- game.has_win_loss (validation_result); targets=validation:validation_fixed_win_loss: Game exposes victory, failure, level completion, and restart states.
- game.has_progression_systems (validation_result); targets=validation:validation_fixed_progression: Game includes level, health, energy, cargo, timer, and objective progression.
- game.has_unique_gameplay (validation_result); targets=validation:validation_fixed_unique_gameplay: Game has a distinct gameplay signature instead of sharing only a themed template.

## Feedback Lifecycle

- HUD needs explicit objective and controls text before release. [major] status=closed; decision=fix_now; regression=Moon Cartographer exposes objective and controls (passed); resolution=Fixed artifact exposes objective and controls in HUD text.

## Regression Tests

- Moon Cartographer exposes objective and controls in scripts/run-v002-medium-games.mjs: passed; validation=validation_fixed_controls; evidence=evidence_artifact_moon-cartographer_fixed_validation_fixed_controls

## Final Decision

- final_answer:decision_moon-cartographer_final -> committed

## Open Blockers

- None


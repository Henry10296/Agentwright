# AgentWright Trace Report

## Run Summary

- Run: run_1
- Schema: 0.0.2
- Agent: medium-game-generator-asteroid-miner
- Adapter: medium-game-generator-asteroid-miner
- Status: passed
- Summary: passed

## Artifacts

- asteroid-miner.html (html, model) at docs\experiments\v002-medium-games\artifacts\asteroid-miner.html; sha256=ff9a115753e142b8624d23d1de10831441b7f16baa09c93500e8ff99e59a8ef9; size=7869
- asteroid-miner.fixed.html (html, manual_fix) at docs\experiments\v002-medium-games\artifacts\asteroid-miner.fixed.html; sha256=bb9e66fca74b58c917c5989fbd61425feae9850a66c882519f04c2f5d7b7f139; size=8022

## Validation Results

- html.syntax on artifact:artifact_asteroid-miner_draft -> passed; evidence=evidence_artifact_asteroid-miner_draft_validation_draft_syntax; HTML inline script syntax passed for 1 script block(s).
- html.contains_canvas on artifact:artifact_asteroid-miner_draft -> passed; evidence=evidence_artifact_asteroid-miner_draft_validation_draft_canvas; HTML contains a canvas element.
- html.contains_script on artifact:artifact_asteroid-miner_draft -> passed; evidence=evidence_artifact_asteroid-miner_draft_validation_draft_script; HTML contains a script element.
- html.syntax on artifact:artifact_asteroid-miner_fixed -> passed; evidence=evidence_artifact_asteroid-miner_fixed_validation_fixed_syntax; HTML inline script syntax passed for 1 script block(s).
- html.contains_canvas on artifact:artifact_asteroid-miner_fixed -> passed; evidence=evidence_artifact_asteroid-miner_fixed_validation_fixed_canvas; HTML contains a canvas element.
- html.contains_script on artifact:artifact_asteroid-miner_fixed -> passed; evidence=evidence_artifact_asteroid-miner_fixed_validation_fixed_script; HTML contains a script element.
- html.contains_controls_text on artifact:artifact_asteroid-miner_fixed -> passed; evidence=evidence_artifact_asteroid-miner_fixed_validation_fixed_controls; HTML exposes goal or controls text.
- game.has_stateful_loop on artifact:artifact_asteroid-miner_fixed -> passed; evidence=evidence_artifact_asteroid-miner_fixed_validation_fixed_medium_loop; Game has a stateful update/draw loop with player action.
- game.has_win_loss on artifact:artifact_asteroid-miner_fixed -> passed; evidence=evidence_artifact_asteroid-miner_fixed_validation_fixed_win_loss; Game exposes victory, failure, level completion, and restart states.
- game.has_progression_systems on artifact:artifact_asteroid-miner_fixed -> passed; evidence=evidence_artifact_asteroid-miner_fixed_validation_fixed_progression; Game includes level, health, energy, cargo, timer, and objective progression.
- game.has_unique_gameplay on artifact:artifact_asteroid-miner_fixed -> passed; evidence=evidence_artifact_asteroid-miner_fixed_validation_fixed_unique_gameplay; Game has a distinct gameplay signature instead of sharing only a themed template.

## Evidence Bundles

- html.syntax (validation_result); targets=validation:validation_draft_syntax: HTML inline script syntax passed for 1 script block(s).
- html.contains_canvas (validation_result); targets=validation:validation_draft_canvas: HTML contains a canvas element.
- html.contains_script (validation_result); targets=validation:validation_draft_script: HTML contains a script element.
- Asteroid Miner playtest note (manual_note); targets=feedback:feedback_asteroid-miner_hud: HUD needs explicit objective and controls text before release.
- html.syntax (validation_result); targets=validation:validation_fixed_syntax: HTML inline script syntax passed for 1 script block(s).
- html.contains_canvas (validation_result); targets=validation:validation_fixed_canvas: HTML contains a canvas element.
- html.contains_script (validation_result); targets=validation:validation_fixed_script: HTML contains a script element.
- html.contains_controls_text (validation_result); targets=validation:validation_fixed_controls: HTML exposes goal or controls text.
- game.has_stateful_loop (validation_result); targets=validation:validation_fixed_medium_loop: Game has a stateful update/draw loop with player action.
- game.has_win_loss (validation_result); targets=validation:validation_fixed_win_loss: Game exposes victory, failure, level completion, and restart states.
- game.has_progression_systems (validation_result); targets=validation:validation_fixed_progression: Game includes level, health, energy, cargo, timer, and objective progression.
- game.has_unique_gameplay (validation_result); targets=validation:validation_fixed_unique_gameplay: Game has a distinct gameplay signature instead of sharing only a themed template.

## Feedback Lifecycle

- HUD needs explicit objective and controls text before release. [major] status=closed; decision=fix_now; regression=Asteroid Miner exposes objective and controls (passed); resolution=Fixed artifact exposes objective and controls in HUD text.

## Regression Tests

- Asteroid Miner exposes objective and controls in scripts/run-v002-medium-games.mjs: passed; validation=validation_fixed_controls; evidence=evidence_artifact_asteroid-miner_fixed_validation_fixed_controls

## Final Decision

- final_answer:decision_asteroid-miner_final -> committed

## Open Blockers

- None


# AgentWright Trace Report

## Run Summary

- Run: run_6
- Schema: 0.0.2
- Agent: medium-game-generator-neon-sous-chef
- Adapter: medium-game-generator-neon-sous-chef
- Status: passed
- Summary: passed

## Artifacts

- neon-sous-chef.html (html, model) at docs\experiments\v002-medium-games\artifacts\neon-sous-chef.html; sha256=519c97fbedbddb886693fbec06db684dd2767be48a65cc92b6b4077dabc26096; size=6930
- neon-sous-chef.fixed.html (html, manual_fix) at docs\experiments\v002-medium-games\artifacts\neon-sous-chef.fixed.html; sha256=3af54697d2bcc249354d0f14525168bb88b4dcf2401cf598702e004ec27455f4; size=7080

## Validation Results

- html.syntax on artifact:artifact_neon-sous-chef_draft -> passed; evidence=evidence_artifact_neon-sous-chef_draft_validation_draft_syntax; HTML inline script syntax passed for 1 script block(s).
- html.contains_canvas on artifact:artifact_neon-sous-chef_draft -> passed; evidence=evidence_artifact_neon-sous-chef_draft_validation_draft_canvas; HTML contains a canvas element.
- html.contains_script on artifact:artifact_neon-sous-chef_draft -> passed; evidence=evidence_artifact_neon-sous-chef_draft_validation_draft_script; HTML contains a script element.
- html.syntax on artifact:artifact_neon-sous-chef_fixed -> passed; evidence=evidence_artifact_neon-sous-chef_fixed_validation_fixed_syntax; HTML inline script syntax passed for 1 script block(s).
- html.contains_canvas on artifact:artifact_neon-sous-chef_fixed -> passed; evidence=evidence_artifact_neon-sous-chef_fixed_validation_fixed_canvas; HTML contains a canvas element.
- html.contains_script on artifact:artifact_neon-sous-chef_fixed -> passed; evidence=evidence_artifact_neon-sous-chef_fixed_validation_fixed_script; HTML contains a script element.
- html.contains_controls_text on artifact:artifact_neon-sous-chef_fixed -> passed; evidence=evidence_artifact_neon-sous-chef_fixed_validation_fixed_controls; HTML exposes goal or controls text.
- game.has_stateful_loop on artifact:artifact_neon-sous-chef_fixed -> passed; evidence=evidence_artifact_neon-sous-chef_fixed_validation_fixed_medium_loop; Game has a stateful update/draw loop with player action.
- game.has_win_loss on artifact:artifact_neon-sous-chef_fixed -> passed; evidence=evidence_artifact_neon-sous-chef_fixed_validation_fixed_win_loss; Game exposes victory, failure, level completion, and restart states.
- game.has_progression_systems on artifact:artifact_neon-sous-chef_fixed -> passed; evidence=evidence_artifact_neon-sous-chef_fixed_validation_fixed_progression; Game includes level, health, energy, cargo, timer, and objective progression.
- game.has_unique_gameplay on artifact:artifact_neon-sous-chef_fixed -> passed; evidence=evidence_artifact_neon-sous-chef_fixed_validation_fixed_unique_gameplay; Game has a distinct gameplay signature instead of sharing only a themed template.

## Evidence Bundles

- html.syntax (validation_result); targets=validation:validation_draft_syntax: HTML inline script syntax passed for 1 script block(s).
- html.contains_canvas (validation_result); targets=validation:validation_draft_canvas: HTML contains a canvas element.
- html.contains_script (validation_result); targets=validation:validation_draft_script: HTML contains a script element.
- Neon Sous Chef playtest note (manual_note); targets=feedback:feedback_neon-sous-chef_hud: HUD needs explicit objective and controls text before release.
- html.syntax (validation_result); targets=validation:validation_fixed_syntax: HTML inline script syntax passed for 1 script block(s).
- html.contains_canvas (validation_result); targets=validation:validation_fixed_canvas: HTML contains a canvas element.
- html.contains_script (validation_result); targets=validation:validation_fixed_script: HTML contains a script element.
- html.contains_controls_text (validation_result); targets=validation:validation_fixed_controls: HTML exposes goal or controls text.
- game.has_stateful_loop (validation_result); targets=validation:validation_fixed_medium_loop: Game has a stateful update/draw loop with player action.
- game.has_win_loss (validation_result); targets=validation:validation_fixed_win_loss: Game exposes victory, failure, level completion, and restart states.
- game.has_progression_systems (validation_result); targets=validation:validation_fixed_progression: Game includes level, health, energy, cargo, timer, and objective progression.
- game.has_unique_gameplay (validation_result); targets=validation:validation_fixed_unique_gameplay: Game has a distinct gameplay signature instead of sharing only a themed template.

## Feedback Lifecycle

- HUD needs explicit objective and controls text before release. [major] status=closed; decision=fix_now; regression=Neon Sous Chef exposes objective and controls (passed); resolution=Fixed artifact exposes objective and controls in HUD text.

## Regression Tests

- Neon Sous Chef exposes objective and controls in scripts/run-v002-medium-games.mjs: passed; validation=validation_fixed_controls; evidence=evidence_artifact_neon-sous-chef_fixed_validation_fixed_controls

## Final Decision

- final_answer:decision_neon-sous-chef_final -> committed

## Open Blockers

- None


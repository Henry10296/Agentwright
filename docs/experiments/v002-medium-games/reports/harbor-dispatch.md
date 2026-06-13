# AgentWright Trace Report

## Run Summary

- Run: run_4
- Schema: 0.0.2
- Agent: medium-game-generator-harbor-dispatch
- Adapter: medium-game-generator-harbor-dispatch
- Status: passed
- Summary: passed

## Artifacts

- harbor-dispatch.html (html, model) at docs\experiments\v002-medium-games\artifacts\harbor-dispatch.html; sha256=233ca244a10b98c7109d67c98a42c73b69fe19f5553f24e92d0944a7fec22886; size=7289
- harbor-dispatch.fixed.html (html, manual_fix) at docs\experiments\v002-medium-games\artifacts\harbor-dispatch.fixed.html; sha256=ae4477477199b168c813c3c63af566c176c888b8e5dae85b7ffc954aba92fd1e; size=7446

## Validation Results

- html.syntax on artifact:artifact_harbor-dispatch_draft -> passed; evidence=evidence_artifact_harbor-dispatch_draft_validation_draft_syntax; HTML inline script syntax passed for 1 script block(s).
- html.contains_canvas on artifact:artifact_harbor-dispatch_draft -> passed; evidence=evidence_artifact_harbor-dispatch_draft_validation_draft_canvas; HTML contains a canvas element.
- html.contains_script on artifact:artifact_harbor-dispatch_draft -> passed; evidence=evidence_artifact_harbor-dispatch_draft_validation_draft_script; HTML contains a script element.
- html.syntax on artifact:artifact_harbor-dispatch_fixed -> passed; evidence=evidence_artifact_harbor-dispatch_fixed_validation_fixed_syntax; HTML inline script syntax passed for 1 script block(s).
- html.contains_canvas on artifact:artifact_harbor-dispatch_fixed -> passed; evidence=evidence_artifact_harbor-dispatch_fixed_validation_fixed_canvas; HTML contains a canvas element.
- html.contains_script on artifact:artifact_harbor-dispatch_fixed -> passed; evidence=evidence_artifact_harbor-dispatch_fixed_validation_fixed_script; HTML contains a script element.
- html.contains_controls_text on artifact:artifact_harbor-dispatch_fixed -> passed; evidence=evidence_artifact_harbor-dispatch_fixed_validation_fixed_controls; HTML exposes goal or controls text.
- game.has_stateful_loop on artifact:artifact_harbor-dispatch_fixed -> passed; evidence=evidence_artifact_harbor-dispatch_fixed_validation_fixed_medium_loop; Game has a stateful update/draw loop with player action.
- game.has_win_loss on artifact:artifact_harbor-dispatch_fixed -> passed; evidence=evidence_artifact_harbor-dispatch_fixed_validation_fixed_win_loss; Game exposes victory, failure, level completion, and restart states.
- game.has_progression_systems on artifact:artifact_harbor-dispatch_fixed -> passed; evidence=evidence_artifact_harbor-dispatch_fixed_validation_fixed_progression; Game includes level, health, energy, cargo, timer, and objective progression.
- game.has_unique_gameplay on artifact:artifact_harbor-dispatch_fixed -> passed; evidence=evidence_artifact_harbor-dispatch_fixed_validation_fixed_unique_gameplay; Game has a distinct gameplay signature instead of sharing only a themed template.

## Evidence Bundles

- html.syntax (validation_result); targets=validation:validation_draft_syntax: HTML inline script syntax passed for 1 script block(s).
- html.contains_canvas (validation_result); targets=validation:validation_draft_canvas: HTML contains a canvas element.
- html.contains_script (validation_result); targets=validation:validation_draft_script: HTML contains a script element.
- Harbor Dispatch playtest note (manual_note); targets=feedback:feedback_harbor-dispatch_hud: HUD needs explicit objective and controls text before release.
- html.syntax (validation_result); targets=validation:validation_fixed_syntax: HTML inline script syntax passed for 1 script block(s).
- html.contains_canvas (validation_result); targets=validation:validation_fixed_canvas: HTML contains a canvas element.
- html.contains_script (validation_result); targets=validation:validation_fixed_script: HTML contains a script element.
- html.contains_controls_text (validation_result); targets=validation:validation_fixed_controls: HTML exposes goal or controls text.
- game.has_stateful_loop (validation_result); targets=validation:validation_fixed_medium_loop: Game has a stateful update/draw loop with player action.
- game.has_win_loss (validation_result); targets=validation:validation_fixed_win_loss: Game exposes victory, failure, level completion, and restart states.
- game.has_progression_systems (validation_result); targets=validation:validation_fixed_progression: Game includes level, health, energy, cargo, timer, and objective progression.
- game.has_unique_gameplay (validation_result); targets=validation:validation_fixed_unique_gameplay: Game has a distinct gameplay signature instead of sharing only a themed template.

## Feedback Lifecycle

- HUD needs explicit objective and controls text before release. [major] status=closed; decision=fix_now; regression=Harbor Dispatch exposes objective and controls (passed); resolution=Fixed artifact exposes objective and controls in HUD text.

## Regression Tests

- Harbor Dispatch exposes objective and controls in scripts/run-v002-medium-games.mjs: passed; validation=validation_fixed_controls; evidence=evidence_artifact_harbor-dispatch_fixed_validation_fixed_controls

## Final Decision

- final_answer:decision_harbor-dispatch_final -> committed

## Open Blockers

- None


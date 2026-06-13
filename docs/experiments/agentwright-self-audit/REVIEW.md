# AgentWright Self-Audit Review

## Result

- Status: blocked
- Validations: 8
- Failed validations: 5
- Feedback records: 5

## Failed Findings

- aw.agent_behavior_semantics_not_strict: AgentWright records and gates artifact/evidence/feedback structure, but it does not yet define a first-class policy for judging whether the agent understood intent, chose a reasonable action path, or produced a high-quality trajectory.
- aw.medium_games_not_in_default_test_gate: The expensive medium-games experiment is not part of the default test script, so a normal pnpm test can pass while the showcase experiment is stale or broken.
- aw.validation_kind_has_no_registry: ValidationKind accepts arbitrary strings. This makes experiments easy to extend, but AW has no central registry, owner, severity, or required evidence schema for custom validations.
- aw.trace_blocker_ids_not_populated: AgentTraceV002 exposes blockerIds, but TraceRecorder.createTrace does not populate them. Reports infer blockers textually instead of carrying structured blocker IDs.
- aw.legacy_evidence_attached_shape_is_ambiguous: AgentEvent has two evidence.attached variants: legacy claim attachment and v0.0.2 target attachment. The runtime handles both, but the event contract is ambiguous.

## Passed Findings

- aw.medium_games_have_unique_gameplay_gate: Current medium-games run has 110 validations and 120 evidence bundles; unique gameplay gate exists.
- aw.workspace_check_requires_missing_github_ci: scripts/check-workspace.mjs requires .github/workflows/ci.yml and the file exists in this checkout.
- aw.gallery_preview_exposes_visual_difference: Gallery links 10 fixed artifacts and uses the taller preview frame so visual differences are visible without opening each game.

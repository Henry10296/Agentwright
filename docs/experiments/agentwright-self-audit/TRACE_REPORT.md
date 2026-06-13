# AgentWright Trace Report

## Run Summary

- Run: run_1
- Schema: 0.0.2
- Agent: agentwright-self-audit
- Adapter: agentwright-self-audit
- Status: blocked
- Summary: aw.agent_behavior_semantics_not_strict, aw.medium_games_not_in_default_test_gate, aw.validation_kind_has_no_registry, aw.trace_blocker_ids_not_populated, aw.legacy_evidence_attached_shape_is_ambiguous
- Error: aw.agent_behavior_semantics_not_strict, aw.medium_games_not_in_default_test_gate, aw.validation_kind_has_no_registry, aw.trace_blocker_ids_not_populated, aw.legacy_evidence_attached_shape_is_ambiguous

## Artifacts

- AUDIT_INPUT.md (markdown, test_fixture) at docs\experiments\agentwright-self-audit\AUDIT_INPUT.md; sha256=58bff4516fb3c8ea3c7c69525e033641cadb93fbc065d9d5596adee26f3316f2; size=1685

## Validation Results

- aw.medium_games_have_unique_gameplay_gate on artifact:artifact_agentwright_audit_input -> passed; evidence=evidence_aw.medium_games_have_unique_gameplay_gate; Current medium-games run has 110 validations and 120 evidence bundles; unique gameplay gate exists.
- aw.agent_behavior_semantics_not_strict on artifact:artifact_agentwright_audit_input -> failed; evidence=evidence_aw.agent_behavior_semantics_not_strict; AgentWright records and gates artifact/evidence/feedback structure, but it does not yet define a first-class policy for judging whether the agent understood intent, chose a reasonable action path, or produced a high-quality trajectory.
- aw.medium_games_not_in_default_test_gate on artifact:artifact_agentwright_audit_input -> failed; evidence=evidence_aw.medium_games_not_in_default_test_gate; The expensive medium-games experiment is not part of the default test script, so a normal pnpm test can pass while the showcase experiment is stale or broken.
- aw.validation_kind_has_no_registry on artifact:artifact_agentwright_audit_input -> failed; evidence=evidence_aw.validation_kind_has_no_registry; ValidationKind accepts arbitrary strings. This makes experiments easy to extend, but AW has no central registry, owner, severity, or required evidence schema for custom validations.
- aw.trace_blocker_ids_not_populated on artifact:artifact_agentwright_audit_input -> failed; evidence=evidence_aw.trace_blocker_ids_not_populated; AgentTraceV002 exposes blockerIds, but TraceRecorder.createTrace does not populate them. Reports infer blockers textually instead of carrying structured blocker IDs.
- aw.legacy_evidence_attached_shape_is_ambiguous on artifact:artifact_agentwright_audit_input -> failed; evidence=evidence_aw.legacy_evidence_attached_shape_is_ambiguous; AgentEvent has two evidence.attached variants: legacy claim attachment and v0.0.2 target attachment. The runtime handles both, but the event contract is ambiguous.
- aw.workspace_check_requires_missing_github_ci on artifact:artifact_agentwright_audit_input -> passed; evidence=evidence_aw.workspace_check_requires_missing_github_ci; scripts/check-workspace.mjs requires .github/workflows/ci.yml and the file exists in this checkout.
- aw.gallery_preview_exposes_visual_difference on artifact:artifact_agentwright_audit_input -> passed; evidence=evidence_aw.gallery_preview_exposes_visual_difference; Gallery links 10 fixed artifacts and uses the taller preview frame so visual differences are visible without opening each game.

## Evidence Bundles

- aw.medium_games_have_unique_gameplay_gate (validation_result); targets=validation:aw.medium_games_have_unique_gameplay_gate: Current medium-games run has 110 validations and 120 evidence bundles; unique gameplay gate exists.
- aw.agent_behavior_semantics_not_strict (validation_result); targets=validation:aw.agent_behavior_semantics_not_strict: AgentWright records and gates artifact/evidence/feedback structure, but it does not yet define a first-class policy for judging whether the agent understood intent, chose a reasonable action path, or produced a high-quality trajectory.
- aw.medium_games_not_in_default_test_gate (validation_result); targets=validation:aw.medium_games_not_in_default_test_gate: The expensive medium-games experiment is not part of the default test script, so a normal pnpm test can pass while the showcase experiment is stale or broken.
- aw.validation_kind_has_no_registry (validation_result); targets=validation:aw.validation_kind_has_no_registry: ValidationKind accepts arbitrary strings. This makes experiments easy to extend, but AW has no central registry, owner, severity, or required evidence schema for custom validations.
- aw.trace_blocker_ids_not_populated (validation_result); targets=validation:aw.trace_blocker_ids_not_populated: AgentTraceV002 exposes blockerIds, but TraceRecorder.createTrace does not populate them. Reports infer blockers textually instead of carrying structured blocker IDs.
- aw.legacy_evidence_attached_shape_is_ambiguous (validation_result); targets=validation:aw.legacy_evidence_attached_shape_is_ambiguous: AgentEvent has two evidence.attached variants: legacy claim attachment and v0.0.2 target attachment. The runtime handles both, but the event contract is ambiguous.
- aw.workspace_check_requires_missing_github_ci (validation_result); targets=validation:aw.workspace_check_requires_missing_github_ci: scripts/check-workspace.mjs requires .github/workflows/ci.yml and the file exists in this checkout.
- aw.gallery_preview_exposes_visual_difference (validation_result); targets=validation:aw.gallery_preview_exposes_visual_difference: Gallery links 10 fixed artifacts and uses the taller preview frame so visual differences are visible without opening each game.

## Feedback Lifecycle

- AgentWright records and gates artifact/evidence/feedback structure, but it does not yet define a first-class policy for judging whether the agent understood intent, chose a reasonable action path, or produced a high-quality trajectory. [blocking] status=triaged; decision=fix_now
- The expensive medium-games experiment is not part of the default test script, so a normal pnpm test can pass while the showcase experiment is stale or broken. [major] status=triaged; decision=fix_now
- ValidationKind accepts arbitrary strings. This makes experiments easy to extend, but AW has no central registry, owner, severity, or required evidence schema for custom validations. [major] status=triaged; decision=fix_now
- AgentTraceV002 exposes blockerIds, but TraceRecorder.createTrace does not populate them. Reports infer blockers textually instead of carrying structured blocker IDs. [major] status=triaged; decision=fix_now
- AgentEvent has two evidence.attached variants: legacy claim attachment and v0.0.2 target attachment. The runtime handles both, but the event contract is ambiguous. [major] status=triaged; decision=fix_now

## Regression Tests

- None

## Final Decision

- None

## Open Blockers

- validation aw.agent_behavior_semantics_not_strict is failed
- validation aw.medium_games_not_in_default_test_gate is failed
- validation aw.validation_kind_has_no_registry is failed
- validation aw.trace_blocker_ids_not_populated is failed
- validation aw.legacy_evidence_attached_shape_is_ambiguous is failed
- blocking feedback feedback_aw.agent_behavior_semantics_not_strict is triaged
- feedback feedback_aw.agent_behavior_semantics_not_strict has no regression
- feedback feedback_aw.medium_games_not_in_default_test_gate has no regression
- feedback feedback_aw.validation_kind_has_no_registry has no regression
- feedback feedback_aw.trace_blocker_ids_not_populated has no regression
- feedback feedback_aw.legacy_evidence_attached_shape_is_ambiguous has no regression


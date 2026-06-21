# AgentWright Trace Report

## Run Summary

- Run: run_1
- Schema: 0.0.3
- Agent: agentwright-self-audit
- Adapter: agentwright-self-audit
- Status: passed
- Summary: aw.validation_kind_has_no_registry, aw.trace_blocker_ids_not_populated, aw.legacy_evidence_attached_shape_is_ambiguous
- Error: aw.validation_kind_has_no_registry, aw.trace_blocker_ids_not_populated, aw.legacy_evidence_attached_shape_is_ambiguous

## Artifacts

- AUDIT_INPUT.md (markdown, test_fixture) at docs\experiments\agentwright-self-audit\AUDIT_INPUT.md; sha256=1725c9475d465de46bf7c1ed5809224063cfe6976733c2016aabfe1c8ca12d46; size=1389

## Validation Results

- aw.default_scripts_stay_on_agentwright_core on artifact:artifact_agentwright_audit_input -> passed; evidence=evidence_aw.default_scripts_stay_on_agentwright_core; Default package scripts build, test, check, report, and run the v0.0.3 agent-playwright demo without off-domain showcase commands.
- aw.agent_playwright_demo_exists on artifact:artifact_agentwright_audit_input -> passed; evidence=evidence_aw.agent_playwright_demo_exists; The v0.0.3 demo exercises AgentEvent to AgentDOM projection, intent/trajectory locators, expectation gates, and final decision commit.
- aw.agent_behavior_semantics_gate_present on artifact:artifact_agentwright_audit_input -> passed; evidence=evidence_aw.agent_behavior_semantics_gate_present; AgentWright now exposes first-class intent, constraint, success-criteria, plan, trajectory, step-quality, and decision gates for agent behavior review.
- aw.validation_kind_has_no_registry on artifact:artifact_agentwright_audit_input -> failed; evidence=evidence_aw.validation_kind_has_no_registry; ValidationKind accepts arbitrary strings. This makes experiments easy to extend, but AW has no central registry, owner, severity, or required evidence schema for custom validations.
- aw.trace_blocker_ids_not_populated on artifact:artifact_agentwright_audit_input -> failed; evidence=evidence_aw.trace_blocker_ids_not_populated; AgentTraceV002 exposes blockerIds, but TraceRecorder.createTrace does not populate them. Reports infer blockers textually instead of carrying structured blocker IDs.
- aw.legacy_evidence_attached_shape_is_ambiguous on artifact:artifact_agentwright_audit_input -> failed; evidence=evidence_aw.legacy_evidence_attached_shape_is_ambiguous; AgentEvent has two evidence.attached variants: legacy claim attachment and v0.0.2 target attachment. The runtime handles both, but the event contract is ambiguous.
- aw.workspace_check_matches_checkout on artifact:artifact_agentwright_audit_input -> passed; evidence=evidence_aw.workspace_check_matches_checkout; scripts/check-workspace.mjs is aligned with the files present in this checkout.

## Evidence Bundles

- aw.default_scripts_stay_on_agentwright_core (validation_result); targets=validation:aw.default_scripts_stay_on_agentwright_core: Default package scripts build, test, check, report, and run the v0.0.3 agent-playwright demo without off-domain showcase commands.
- aw.agent_playwright_demo_exists (validation_result); targets=validation:aw.agent_playwright_demo_exists: The v0.0.3 demo exercises AgentEvent to AgentDOM projection, intent/trajectory locators, expectation gates, and final decision commit.
- aw.agent_behavior_semantics_gate_present (validation_result); targets=validation:aw.agent_behavior_semantics_gate_present: AgentWright now exposes first-class intent, constraint, success-criteria, plan, trajectory, step-quality, and decision gates for agent behavior review.
- aw.validation_kind_has_no_registry (validation_result); targets=validation:aw.validation_kind_has_no_registry: ValidationKind accepts arbitrary strings. This makes experiments easy to extend, but AW has no central registry, owner, severity, or required evidence schema for custom validations.
- aw.trace_blocker_ids_not_populated (validation_result); targets=validation:aw.trace_blocker_ids_not_populated: AgentTraceV002 exposes blockerIds, but TraceRecorder.createTrace does not populate them. Reports infer blockers textually instead of carrying structured blocker IDs.
- aw.legacy_evidence_attached_shape_is_ambiguous (validation_result); targets=validation:aw.legacy_evidence_attached_shape_is_ambiguous: AgentEvent has two evidence.attached variants: legacy claim attachment and v0.0.2 target attachment. The runtime handles both, but the event contract is ambiguous.
- aw.workspace_check_matches_checkout (validation_result); targets=validation:aw.workspace_check_matches_checkout: scripts/check-workspace.mjs is aligned with the files present in this checkout.

## Feedback Lifecycle

- ValidationKind accepts arbitrary strings. This makes experiments easy to extend, but AW has no central registry, owner, severity, or required evidence schema for custom validations. [major] status=triaged; decision=fix_now
- AgentTraceV002 exposes blockerIds, but TraceRecorder.createTrace does not populate them. Reports infer blockers textually instead of carrying structured blocker IDs. [major] status=triaged; decision=fix_now
- AgentEvent has two evidence.attached variants: legacy claim attachment and v0.0.2 target attachment. The runtime handles both, but the event contract is ambiguous. [major] status=triaged; decision=fix_now

## Regression Tests

- None

## Intent Alignment

### Intents

- None

### Constraints

- None

### Success Criteria

- None

### Plans

- None

## Trajectory Quality

- None

### Step Quality

- None

## Trajectory Findings

- None

## Final Decision

- None

## Open Blockers

- validation aw.validation_kind_has_no_registry is failed
- validation aw.trace_blocker_ids_not_populated is failed
- validation aw.legacy_evidence_attached_shape_is_ambiguous is failed
- feedback feedback_aw.validation_kind_has_no_registry has no regression
- feedback feedback_aw.trace_blocker_ids_not_populated has no regression
- feedback feedback_aw.legacy_evidence_attached_shape_is_ambiguous has no regression


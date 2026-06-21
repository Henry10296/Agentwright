# AgentWright Self-Audit Input

- aw.default_scripts_stay_on_agentwright_core: passed; Default package scripts build, test, check, report, and run the v0.0.3 agent-playwright demo without off-domain showcase commands.
- aw.agent_playwright_demo_exists: passed; The v0.0.3 demo exercises AgentEvent to AgentDOM projection, intent/trajectory locators, expectation gates, and final decision commit.
- aw.agent_behavior_semantics_gate_present: passed; AgentWright now exposes first-class intent, constraint, success-criteria, plan, trajectory, step-quality, and decision gates for agent behavior review.
- aw.validation_kind_has_no_registry: failed; ValidationKind accepts arbitrary strings. This makes experiments easy to extend, but AW has no central registry, owner, severity, or required evidence schema for custom validations.
- aw.trace_blocker_ids_not_populated: failed; AgentTraceV002 exposes blockerIds, but TraceRecorder.createTrace does not populate them. Reports infer blockers textually instead of carrying structured blocker IDs.
- aw.legacy_evidence_attached_shape_is_ambiguous: failed; AgentEvent has two evidence.attached variants: legacy claim attachment and v0.0.2 target attachment. The runtime handles both, but the event contract is ambiguous.
- aw.workspace_check_matches_checkout: passed; scripts/check-workspace.mjs is aligned with the files present in this checkout.

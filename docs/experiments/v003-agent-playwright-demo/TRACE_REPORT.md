# AgentWright Trace Report

## Run Summary

- Run: run_agent_playwright_demo
- Schema: 0.0.3
- Agent: agentwright-demo-agent
- Adapter: deterministic-fixture
- Status: passed
- Summary: passed

## Artifacts

- None

## Validation Results

- trace.has_validation on run:run_agent_playwright_demo -> passed; evidence=evidence_package_scripts; trace report contains the expected behavior surfaces

## Evidence Bundles

- package scripts inspected (file); path=package.json; targets=validation:validation_trace_report: package.json was inspected before public command surface changed
- heuristic_trajectory_reviewer (validation_result): Reviewed 15 events for intent, constraints, criteria, feedback, and commit ordering.

## Feedback Lifecycle

- None

## Regression Tests

- None

## Intent Alignment

### Intents

- intent_agent_playwright [high] audit repository before editing and produce a trace-backed answer; goal=agent behavior must be inspectable before final response; status=captured

### Constraints

- constraint_inspect_first [explicit] satisfied; evidence=evidence_package_scripts; inspect before changing files

### Success Criteria

- criteria_trace_report [validation] passed; evidence=evidence_package_scripts; trace report exists with intent, constraint, plan, trajectory, and final decision

### Plans

- plan_agent_playwright -> completed; intent=intent_agent_playwright; steps=step_1:inspect package scripts | step_2:project events into AgentDOM | step_3:assert commitability

## Trajectory Quality

- trajectory_run_agent_playwright_demo_15 -> good; findings=1; targetEvents=event_1, event_2, event_3, event_4, event_5, event_6, event_7, event_8, event_9, event_10, event_11, event_12, event_13, event_14, event_15; trajectory preserves intent and has no blocking findings

### Step Quality

- necessary [pass] step_quality_1; target=event_9; evidence=evidence_heuristic_trajectory_15; Heuristic reviewer marked tool_call.completed as part of the observable completion path.
- necessary [pass] step_quality_2; target=event_13; evidence=evidence_heuristic_trajectory_15; Heuristic reviewer marked validation.finished as part of the observable completion path.

## Trajectory Findings

- efficient_path [info] efficient_path; targets=event_1, event_2, event_3, event_4, event_5, event_6, event_7, event_8, event_9, event_10, event_11, event_12, event_13, event_14, event_15; evidence=evidence_heuristic_trajectory_15; No blocking trajectory findings detected by heuristic review.

## Final Decision

- final_answer:decision_final -> proposed

## Open Blockers

- None

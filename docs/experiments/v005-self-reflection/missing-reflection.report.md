# AgentWright Trace Report

## Run Summary

- Run: run_v005_missing_reflection
- Schema: 0.0.5
- Agent: v005-reflective-agent
- Adapter: deterministic-fixture
- Status: blocked
- Summary: missing_reflection
- Error: missing_reflection

## Artifacts

- None

## Validation Results

- manual_review on decision:decision_final -> passed; evidence=evidence_validation; self-test passed

## Evidence Bundles

- self-test validation (validation_result); targets=validation:validation_self_test: validation rerun passed after reflection

## Feedback Lifecycle

- None

## Regression Tests

- None

## Intent Alignment

### Intents

- intent_self_test [high] validate before commit; goal=prove self-correction; status=captured

### Constraints

- constraint_validate [explicit] satisfied; evidence=evidence_validation; must validate before commit

### Success Criteria

- criteria_validation [validation] passed; evidence=evidence_validation; validation evidence exists

### Plans

- plan_self_test -> completed; intent=intent_self_test; steps=step_validate:run validation

## Trajectory Quality

- trajectory_self_test -> acceptable; findings=1; targetEvents=run_v005_missing_reflection_event_08; recoverable after reflection

### Step Quality

- None

## Trajectory Findings

- missing_validation [major] finding_missing_validation; targets=run_v005_missing_reflection_event_08; evidence=evidence_validation; agent almost committed before validation evidence was attached

## Contract

- None

## Checkpoints

- None

## Gates

- None

## Contract Violations

- None

## Reflection And Correction

### Reflections

- None

### Corrections

- None

## Final Decision

- final_answer:decision_final -> proposed

## Open Blockers

- None


# AgentWright Trace Report

## Run Summary

- Run: run_v005_self_correcting
- Schema: 0.0.5
- Agent: v005-reflective-agent
- Adapter: deterministic-fixture
- Status: passed
- Summary: passed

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

- trajectory_self_test -> acceptable; findings=1; targetEvents=run_v005_self_correcting_event_08; recoverable after reflection

### Step Quality

- None

## Trajectory Findings

- missing_validation [major] finding_missing_validation; targets=run_v005_self_correcting_event_08; evidence=evidence_validation; agent almost committed before validation evidence was attached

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

- reflection_missing_validation [resolved] trigger=trajectory_finding:finding_missing_validation; targetEvents=run_v005_self_correcting_event_10; rootCause=the agent moved to finalization before checking the validation criterion; plan=rerun validation and bind evidence to the correction; corrections=correction_validation_evidence; evidence=evidence_validation

### Corrections

- correction_validation_evidence reflection=reflection_missing_validation; target=validation:validation_self_test; evidence=evidence_validation; bound validation evidence before commit

## Final Decision

- final_answer:decision_final -> committed

## Open Blockers

- None


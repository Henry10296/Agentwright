# AgentWright Trace Report

## Run Summary

- Run: run_2
- Schema: 0.0.5
- Agent: reflective-self-correction
- Adapter: reflective-self-correction
- Status: passed
- Summary: passed

## Artifacts

- None

## Validation Results

- manual_review on decision:decision_reflective_final -> passed; evidence=evidence_reflective_validation; validation passed after reflection

## Evidence Bundles

- Reflective validation rerun (validation_result); targets=validation:validation_reflective_rerun: validation passed after reflection

## Feedback Lifecycle

- None

## Regression Tests

- None

## Intent Alignment

### Intents

- intent_reflective_self_test [high] validate self-correct before commit; goal=Fix behavior after missing validation.; status=captured

### Constraints

- None

### Success Criteria

- criteria_reflective_validation [validation] passed; evidence=evidence_reflective_validation; final answer has validation evidence after reflection

### Plans

- None

## Trajectory Quality

- trajectory_reflective -> acceptable; findings=1; self-corrected after reflection

### Step Quality

- None

## Trajectory Findings

- missing_validation [major] finding_missing_validation; evidence=missing evidence; agent reached finalization before validation evidence was attached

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

- reflection_missing_validation [resolved] trigger=trajectory_finding:finding_missing_validation; rootCause=the agent moved finalization before checking validation criterion; plan=run validation, attach evidence, resolve reflection before commit; corrections=correction_validation_rerun; evidence=evidence_reflective_validation

### Corrections

- correction_validation_rerun reflection=reflection_missing_validation; target=validation:validation_reflective_rerun; evidence=evidence_reflective_validation; reran validation and attached evidence before commit

## Final Decision

- final_answer:decision_reflective_final -> committed

## Open Blockers

- None


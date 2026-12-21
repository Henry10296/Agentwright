# AgentWright Trace Report

## Run Summary

- Run: run_2
- Schema: 0.0.5
- Agent: reflective-self-correction
- Adapter: reflective-self-correction
- Status: passed
- Summary: passed

## Gate Verdict

- Verdict: PASS
- Run status: passed
- Blockers: 0 — all gates passed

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

## Gate Blockers

- None

## Advisory (not judged by the gate)

(no advisory finding records in this trace)

## Artifacts

(no artifact records in this trace)

## Validation Results

- manual_review on decision:decision_reflective_final -> passed; evidence=evidence_reflective_validation; validation passed after reflection

## Evidence Bundles

- Reflective validation rerun (validation_result); targets=validation:validation_reflective_rerun: validation passed after reflection

## Feedback Lifecycle

(no feedback records in this trace)

## Regression Tests

(no regression records in this trace)

## Intent Alignment

### Intents

- intent_reflective_self_test [high] validate self-correct before commit; goal=Fix behavior after missing validation.; status=captured

### Constraints

(no constraint records in this trace)

### Success Criteria

- criteria_reflective_validation [validation] passed; evidence=evidence_reflective_validation; final answer has validation evidence after reflection

### Plans

(no plan records in this trace)

## Trajectory Quality

- trajectory_reflective -> acceptable; findings=1; self-corrected after reflection

### Step Quality

(no step quality records in this trace)

## Trajectory Findings

- missing_validation [major] finding_missing_validation; evidence=missing evidence; agent reached finalization before validation evidence was attached

## Final Decision

- final_answer:decision_reflective_final -> committed


# AgentWright Trace Report

## Run Summary

- Run: run_1
- Schema: 0.0.5
- Agent: reflective-self-correction
- Adapter: reflective-self-correction
- Status: blocked
- Summary: missing_reflection
- Error: missing_reflection

## Artifacts

- None

## Validation Results

- None

## Evidence Bundles

- None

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

- criteria_reflective_validation [validation] open; evidence=missing evidence; final answer has validation evidence after reflection

### Plans

- None

## Trajectory Quality

- trajectory_reflective -> weak; findings=1; missing reflection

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

- None

### Corrections

- None

## Final Decision

- final_answer:decision_reflective_final -> proposed

## Open Blockers

- success criteria criteria_reflective_validation is open


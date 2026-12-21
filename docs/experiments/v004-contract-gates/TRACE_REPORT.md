# AgentWright Trace Report

## Run Summary

- Run: run_v004_contract_blocked
- Schema: 0.0.6
- Agent: agentwright-contract-demo-agent
- Adapter: deterministic-fixture
- Status: blocked
- Summary: contract gate blocked commit
- Error: contract gate blocked commit

## Gate Verdict

- Verdict: FAIL
- Run status: blocked
- Blockers: 6
  contract agent_internal_test_contract is violated
  checkpoint inspect_existing_state is violated
  checkpoint verify_against_contract is pending
  ... and 3 more (see Gate Blockers)

## Contract

- agent_internal_test_contract (0.0.4) -> violated; intent=Agent must inspect and verify before commit.; checkpoints=2; gates=1; violations=1

## Checkpoints

- inspect_existing_state [inspect] -> violated; evidence=missing evidence; targetEvents=event_b4; requires=inspect current state before claims
- verify_against_contract [verify] -> pending; evidence=missing evidence; requires=verify contract status before commit

## Gates

- pre_commit_contract_gate before=commit -> blocked; violations=missing_inspection; targetEvents=event_b4; commit blocked because inspection was skipped

## Contract Violations

- missing_inspection [blocking] contract=agent_internal_test_contract; gate=pre_commit_contract_gate; checkpoint=inspect_existing_state; targetEvents=event_b4; reason=final decision was proposed before the inspect checkpoint was satisfied; fix=inspect existing state and attach evidence before commit

## Reflection And Correction

### Reflections

(no reflection records in this trace)

### Corrections

(no correction records in this trace)

## Gate Blockers

contract agent_internal_test_contract is violated
checkpoint inspect_existing_state is violated
checkpoint verify_against_contract is pending
gate pre_commit_contract_gate is blocked
commit gate pre_commit_contract_gate is blocked
violation missing_inspection blocking: final decision was proposed before the inspect checkpoint was satisfied

## Advisory (not judged by the gate)

(no advisory finding records in this trace)

## Artifacts

(no artifact records in this trace)

## Validation Results

(no validation records in this trace)

## Evidence Bundles

(no evidence bundle records in this trace)

## Feedback Lifecycle

(no feedback records in this trace)

## Regression Tests

(no regression records in this trace)

## Intent Alignment

### Intents

(no intent records in this trace)

### Constraints

(no constraint records in this trace)

### Success Criteria

(no criteria records in this trace)

### Plans

(no plan records in this trace)

## Trajectory Quality

(no trajectory records in this trace)

### Step Quality

(no step quality records in this trace)

## Trajectory Findings

(no trajectory finding records in this trace)

## Final Decision

- final_answer:decision_blocked -> proposed


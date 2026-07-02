# AgentWright Trace Report

## Run Summary

- Run: run_v004_contract_blocked
- Schema: 0.0.4
- Agent: agentwright-contract-demo-agent
- Adapter: deterministic-fixture
- Status: blocked
- Summary: contract gate blocked commit
- Error: contract gate blocked commit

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

## Contract

- agent_internal_test_contract (0.0.4) -> violated; intent=Agent must inspect and verify before commit.; checkpoints=2; gates=1; violations=1

## Checkpoints

- inspect_existing_state [inspect] -> violated; evidence=missing evidence; targetEvents=event_b4; requires=inspect current state before claims
- verify_against_contract [verify] -> pending; evidence=missing evidence; requires=verify contract status before commit

## Gates

- pre_commit_contract_gate before=commit -> blocked; violations=missing_inspection; targetEvents=event_b4; commit blocked because inspection was skipped

## Contract Violations

- missing_inspection [blocking] contract=agent_internal_test_contract; gate=pre_commit_contract_gate; checkpoint=inspect_existing_state; targetEvents=event_b4; reason=final decision was proposed before the inspect checkpoint was satisfied; fix=inspect existing state and attach evidence before commit

## Final Decision

- final_answer:decision_blocked -> proposed

## Open Blockers

- contract agent_internal_test_contract is violated
- contract checkpoint inspect_existing_state is violated
- contract checkpoint verify_against_contract is pending
- contract gate pre_commit_contract_gate is blocked
- commit contract gate pre_commit_contract_gate is blocked
- contract violation missing_inspection is blocking: final decision was proposed before the inspect checkpoint was satisfied


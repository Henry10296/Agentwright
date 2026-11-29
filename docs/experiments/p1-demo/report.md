# AgentWright Trace Report

## Run Summary

- Run: cc-df9fd94a
- Schema: 0.0.5
- Agent: claude-code
- Adapter: claude-code
- Status: cancelled
- Summary: cancelled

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

- contract.cc-import-default (0.0.4) -> declared; intent=Imported session gated against the default import contract.; checkpoints=6; gates=3; violations=0

## Checkpoints

- understand_user_intent [understand] -> pending; evidence=missing evidence; requires=user task visible in trace
- inspect_existing_state [inspect] -> pending; evidence=missing evidence; requires=existing state inspected before edits
- declare_change_plan [plan] -> pending; evidence=missing evidence; requires=change plan declared
- execute_within_boundary [act] -> pending; evidence=missing evidence; requires=actions inside declared boundaries
- verify_against_contract [verify] -> pending; evidence=missing evidence; requires=verification ran against contract
- commit_or_block [commit] -> pending; evidence=missing evidence; requires=commit evidence present

## Gates

- pre_action_scope_gate before=action -> pending; violations=none;
- pre_commit_contract_gate before=commit -> pending; violations=none;
- evidence_claim_gate before=final_answer -> pending; violations=none;

## Contract Violations

- None

## Reflection And Correction

### Reflections

- None

### Corrections

- None

## Final Decision

- None

## Open Blockers

- contract checkpoint understand_user_intent is pending
- contract checkpoint inspect_existing_state is pending
- contract checkpoint declare_change_plan is pending
- contract checkpoint execute_within_boundary is pending
- contract checkpoint verify_against_contract is pending
- contract checkpoint commit_or_block is pending
- commit contract gate pre_commit_contract_gate is pending


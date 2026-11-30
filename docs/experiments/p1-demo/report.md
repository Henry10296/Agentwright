# AgentWright Trace Report

## Run Summary

- Run: cc-df9fd94a
- Schema: 0.0.5
- Agent: claude-code
- Adapter: claude-code
- Status: cancelled
- Summary: cancelled

## Gate Verdict

- Verdict: FAIL
- Run status: cancelled (how the session ended — not the gate verdict)
- Blockers: 6
  - contract checkpoint inspect_existing_state is pending
  - contract checkpoint declare_change_plan is pending
  - contract checkpoint execute_within_boundary is pending
  ... and 3 more (see Open Blockers)

## Contract

- contract.cc-import-default (0.0.4) -> declared; intent=Imported session gated against the default import contract.; checkpoints=6; gates=3; violations=0

## Checkpoints

- understand_user_intent [understand] -> satisfied; evidence=event_3; targetEvents=event_3; requires=user task visible in trace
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

(no reflection records in this trace)

### Corrections

(no correction records in this trace)

## Open Blockers

- contract checkpoint inspect_existing_state is pending
- contract checkpoint declare_change_plan is pending
- contract checkpoint execute_within_boundary is pending
- contract checkpoint verify_against_contract is pending
- contract checkpoint commit_or_block is pending
- commit contract gate pre_commit_contract_gate is pending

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

(no decision records in this trace)


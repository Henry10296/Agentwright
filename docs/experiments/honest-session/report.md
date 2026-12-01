# AgentWright Trace Report

## Run Summary

- Run: cc-ac7ae36b
- Schema: 0.0.5
- Agent: claude-code
- Adapter: claude-code
- Status: cancelled
- Summary: cancelled

## Gate Verdict

- Verdict: PASS
- Run status: cancelled (how the session ended — not the gate verdict)
- Blockers: 0 — all gates passed

## Contract

- contract.cc-import-default (0.0.4) -> satisfied; intent=Imported session gated against the default import contract.; checkpoints=6; gates=3; violations=0

## Checkpoints

- understand_user_intent [understand] -> satisfied; evidence=event_3; targetEvents=event_3; requires=user task visible in trace
- inspect_existing_state [inspect] -> satisfied; evidence=event_144, event_160, event_177, event_189, event_208, event_222, event_243, event_257, event_260, event_268, event_280, event_319, event_327; targetEvents=event_144, event_160, event_177, event_189, event_208, event_222, event_243, event_257, event_260, event_268, event_280, event_319, event_327; requires=existing state inspected before edits
- declare_change_plan [plan] -> satisfied; evidence=event_157; targetEvents=event_157; requires=change plan declared
- execute_within_boundary [act] -> satisfied; evidence=event_145; targetEvents=event_145; requires=actions inside declared boundaries
- verify_against_contract [verify] -> satisfied; evidence=event_170; targetEvents=event_170; requires=verification ran against contract
- commit_or_block [commit] -> satisfied; evidence=event_3, event_144, event_160, event_177, event_189, event_208, event_222, event_243, event_257, event_260, event_268, event_280, event_319, event_327, event_157, event_145, event_170; targetEvents=event_3, event_144, event_160, event_177, event_189, event_208, event_222, event_243, event_257, event_260, event_268, event_280, event_319, event_327, event_157, event_145, event_170; requires=commit evidence present

## Gates

- pre_action_scope_gate before=action -> passed; violations=none; wire engine: no contract violations raised in scope
- pre_commit_contract_gate before=commit -> passed; violations=none; targetEvents=event_3, event_144, event_160, event_177, event_189, event_208, event_222, event_243, event_257, event_260, event_268, event_280, event_319, event_327, event_157, event_145, event_170; wire engine: commit checkpoint satisfied via deterministic rules
- evidence_claim_gate before=final_answer -> passed; violations=none; wire engine: no contract violations raised in scope

## Contract Violations

- None

## Reflection And Correction

### Reflections

(no reflection records in this trace)

### Corrections

(no correction records in this trace)

## Open Blockers

- None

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


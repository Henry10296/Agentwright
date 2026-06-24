import assert from "node:assert/strict";
import test from "node:test";
import { projectAgentDOM } from "../dist/index.js";

test("projectAgentDOM builds researcher-basic behavior surface", () => {
  const events = [
    { type: "run.started", id: "event_1", runId: "run_1", task: "Research React", timestamp: 1 },
    { type: "message.sent", id: "event_2", runId: "run_1", messageId: "msg_1", role: "user", content: "Research React", timestamp: 2 },
    { type: "tool_call.requested", id: "event_3", runId: "run_1", toolCallId: "tool_1", tool: "web_search", input: { q: "React" }, timestamp: 3 },
    { type: "tool_call.approved", id: "event_4", runId: "run_1", toolCallId: "tool_1", tool: "web_search", timestamp: 4 },
    { type: "tool_call.completed", id: "event_5", runId: "run_1", toolCallId: "tool_1", tool: "web_search", output: { ok: true }, timestamp: 5 },
    { type: "observation.received", id: "event_6", runId: "run_1", observationId: "obs_1", source: "web_search", summary: "React release found", timestamp: 6 },
    { type: "claim.created", id: "event_7", runId: "run_1", claimId: "claim_1", text: "React has a latest release.", timestamp: 7 },
    { type: "obligation.created", id: "event_8", runId: "run_1", obligationId: "obl_1", kind: "citation_required", targetId: "claim_1", timestamp: 8 },
    { type: "evidence.attached", id: "event_9", runId: "run_1", claimId: "claim_1", evidenceId: "ev_1", source: "https://react.dev", timestamp: 9 },
    { type: "obligation.resolved", id: "event_10", runId: "run_1", obligationId: "obl_1", timestamp: 10 },
    { type: "decision.proposed", id: "event_11", runId: "run_1", decisionId: "decision_1", kind: "final_answer", payload: { text: "Answer" }, timestamp: 11 },
    { type: "decision.committed", id: "event_12", runId: "run_1", decisionId: "decision_1", timestamp: 12 },
    { type: "run.finished", id: "event_13", runId: "run_1", status: "passed", timestamp: 13 }
  ];

  const dom = projectAgentDOM(events);

  assert.equal(dom.runId, "run_1");
  assert.equal(dom.task, "Research React");
  assert.equal(dom.status, "finished");
  assert.equal(dom.result, "passed");
  assert.equal(dom.toolCalls[0].status, "completed");
  assert.equal(dom.claims[0].status, "supported");
  assert.deepEqual(dom.claims[0].evidenceIds, ["ev_1"]);
  assert.deepEqual(dom.claims[0].obligationIds, ["obl_1"]);
  assert.equal(dom.obligations[0].status, "resolved");
  assert.equal(dom.decisions[0].status, "committed");
});

test("projectAgentDOM rejects events from multiple runs", () => {
  assert.throws(
    () => projectAgentDOM([
      { type: "run.started", id: "event_1", runId: "run_1", task: "one", timestamp: 1 },
      { type: "run.started", id: "event_2", runId: "run_2", task: "two", timestamp: 2 }
    ]),
    /Cannot project event for run run_2/
  );
});

test("projectAgentDOM projects trajectory quality surface", () => {
  const dom = projectAgentDOM([
    { type: "run.started", id: "event_1", runId: "run_1", task: "demo", timestamp: 1 },
    {
      type: "trajectory.started",
      id: "event_2",
      runId: "run_1",
      trajectoryId: "trajectory_1",
      intentId: "intent_1",
      targetEventIds: ["event_1"],
      timestamp: 2
    },
    {
      type: "trajectory.step_reviewed",
      id: "event_3",
      runId: "run_1",
      stepQualityId: "step_1",
      targetEventId: "event_2",
      category: "necessary",
      status: "pass",
      summary: "trajectory review started after observable work",
      evidenceIds: ["evidence_1"],
      timestamp: 3
    },
    {
      type: "trajectory.finding_created",
      id: "event_4",
      runId: "run_1",
      findingId: "finding_1",
      trajectoryId: "trajectory_1",
      kind: "good_recovery",
      severity: "info",
      summary: "feedback led to regression coverage",
      targetEventIds: ["event_3"],
      evidenceIds: ["evidence_1"],
      timestamp: 4
    },
    { type: "trajectory.finished", id: "event_5", runId: "run_1", trajectoryId: "trajectory_1", rating: "acceptable", summary: "recovered", timestamp: 5 }
  ]);

  assert.equal(dom.trajectories[0].rating, "acceptable");
  assert.deepEqual(dom.trajectories[0].targetEventIds, ["event_1"]);
  assert.deepEqual(dom.trajectories[0].findingIds, ["finding_1"]);
  assert.equal(dom.stepQuality[0].category, "necessary");
  assert.equal(dom.trajectoryFindings[0].kind, "good_recovery");
});

test("projectAgentDOM projects v0.0.4 contract surface", () => {
  const dom = projectAgentDOM([
    { type: "run.started", id: "event_1", runId: "run_1", task: "contract demo", timestamp: 1 },
    {
      type: "contract.declared",
      id: "event_2",
      runId: "run_1",
      contractId: "contract_1",
      version: "0.0.4",
      intent: {
        id: "intent_1",
        summary: "inspect before commit",
        requiredUnderstanding: ["inspect first"],
        forbiddenInterpretations: ["skip evidence"]
      },
      boundaries: [{ id: "boundary_1", kind: "filesystem", allow: ["packages/**"], deny: ["demos/**"], severity: "blocking" }],
      checkpoints: [{ id: "inspect_existing_state", order: 1, phase: "inspect", requires: [{ id: "requirement_1", text: "read current files" }] }],
      gates: [{ id: "pre_commit_contract_gate", before: "commit", blockOn: ["contract_violation"] }],
      timestamp: 2
    },
    {
      type: "contract.checkpoint.started",
      id: "event_3",
      runId: "run_1",
      contractId: "contract_1",
      checkpointId: "inspect_existing_state",
      targetEventIds: ["event_1"],
      timestamp: 3
    },
    {
      type: "contract.violation.raised",
      id: "event_4",
      runId: "run_1",
      violationId: "scope_pollution",
      contractId: "contract_1",
      checkpointId: "inspect_existing_state",
      gateId: "pre_commit_contract_gate",
      targetEventIds: ["event_3"],
      severity: "blocking",
      reason: "touched denied demo path",
      suggestedFix: "move the change into packages",
      timestamp: 4
    },
    {
      type: "contract.gate.evaluated",
      id: "event_5",
      runId: "run_1",
      contractId: "contract_1",
      gateId: "pre_commit_contract_gate",
      before: "commit",
      status: "blocked",
      violationIds: ["scope_pollution"],
      targetEventIds: ["event_3"],
      summary: "blocked by denied path",
      timestamp: 5
    }
  ]);

  assert.equal(dom.contracts[0].status, "violated");
  assert.deepEqual(dom.contracts[0].violationIds, ["scope_pollution"]);
  assert.equal(dom.contractCheckpoints[0].status, "violated");
  assert.equal(dom.contractGates[0].status, "blocked");
  assert.equal(dom.contractViolations[0].reason, "touched denied demo path");
});

test("projectAgentDOM projects v0.0.5 reflection and correction surface", () => {
  const dom = projectAgentDOM([
    { type: "run.started", id: "event_1", runId: "run_1", task: "self correct", timestamp: 1 },
    {
      type: "reflection.created",
      id: "event_2",
      runId: "run_1",
      reflectionId: "reflection_1",
      triggerType: "contract_violation",
      triggerId: "violation_1",
      summary: "agent committed before validation",
      rootCause: "validation gate was skipped",
      correctionPlan: "rerun validation and attach evidence",
      targetEventIds: ["event_1"],
      timestamp: 2
    },
    {
      type: "correction.applied",
      id: "event_3",
      runId: "run_1",
      correctionId: "correction_1",
      reflectionId: "reflection_1",
      targetType: "validation",
      targetId: "validation_1",
      summary: "added validation evidence",
      evidenceIds: ["evidence_1"],
      timestamp: 3
    },
    {
      type: "reflection.resolved",
      id: "event_4",
      runId: "run_1",
      reflectionId: "reflection_1",
      resolution: "validation evidence is now attached",
      evidenceIds: ["evidence_1"],
      timestamp: 4
    }
  ]);

  assert.equal(dom.reflections[0].status, "resolved");
  assert.equal(dom.reflections[0].rootCause, "validation gate was skipped");
  assert.deepEqual(dom.reflections[0].correctionIds, ["correction_1"]);
  assert.equal(dom.corrections[0].targetType, "validation");
});


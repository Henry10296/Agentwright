import assert from "node:assert/strict";
import test from "node:test";
import { TraceRecorder, evaluateCommitReadiness, projectAgentDOM, runFineCheck } from "../dist/index.js";

test("gate engine evaluates live DOM and trace with the same commit rules", () => {
  const runId = "run_gate_engine";
  const events = [
    { type: "run.started", id: "event_1", runId, task: "self-test", timestamp: 1 },
    { type: "message.sent", id: "event_2", runId, messageId: "message_1", role: "user", content: "Validate before commit.", timestamp: 2 },
    { type: "intent.captured", id: "event_3", runId, intentId: "intent_1", summary: "validate before commit", userGoal: "validate", taskType: "validate", sourceMessageId: "message_1", confidence: "high", timestamp: 3 },
    { type: "evidence.created", id: "event_4", runId, evidenceId: "evidence_1", kind: "validation_result", title: "validation evidence", summary: "validation was checked", timestamp: 4 },
    { type: "success_criteria.created", id: "event_5", runId, criteriaId: "criteria_1", text: "validation evidence exists", kind: "validation", timestamp: 5 },
    { type: "success_criteria.status_changed", id: "event_6", runId, criteriaId: "criteria_1", status: "passed", evidenceIds: ["evidence_1"], timestamp: 6 },
    { type: "trajectory.started", id: "event_7", runId, trajectoryId: "trajectory_1", intentId: "intent_1", targetEventIds: ["event_3"], timestamp: 7 },
    {
      type: "trajectory.finding_created",
      id: "event_8",
      runId,
      findingId: "finding_1",
      trajectoryId: "trajectory_1",
      kind: "missing_validation",
      severity: "major",
      summary: "validation was missing before correction",
      targetEventIds: ["event_7"],
      evidenceIds: ["evidence_1"],
      timestamp: 8
    },
    { type: "trajectory.finished", id: "event_9", runId, trajectoryId: "trajectory_1", rating: "acceptable", summary: "needs reflection", timestamp: 9 },
    { type: "decision.proposed", id: "event_10", runId, decisionId: "decision_1", kind: "final_answer", payload: {}, timestamp: 10 },
    { type: "run.finished", id: "event_11", runId, status: "passed", timestamp: 11 }
  ];
  const dom = projectAgentDOM(events);
  const trace = new TraceRecorder(runId, { name: "fixture", adapter: "fixture" }).createTrace(events, dom);

  const domReadiness = evaluateCommitReadiness(dom, "decision_1");
  const traceReadiness = evaluateCommitReadiness(trace);

  assert.equal(domReadiness.status, "failed");
  assert.equal(traceReadiness.status, "failed");
  assert.deepEqual(
    traceReadiness.blockers.map((item) => item.message),
    domReadiness.blockers.filter((item) => item.code !== "decision").map((item) => item.message)
  );
  assert.deepEqual(runFineCheck(trace, "commit").blockers, traceReadiness.blockers.map((item) => item.message));
});

test("gate engine requires intent provenance to resolve to a message", () => {
  const runId = "run_missing_intent_source";
  const trace = createTrace(runId, [
    { type: "run.started", id: "event_1", runId, task: "self-test", timestamp: 1 },
    { type: "intent.captured", id: "event_2", runId, intentId: "intent_1", summary: "validate before commit", userGoal: "validate", taskType: "validate", sourceMessageId: "message_missing", confidence: "high", timestamp: 2 },
    { type: "run.finished", id: "event_3", runId, status: "passed", timestamp: 3 }
  ]);

  const result = runFineCheck(trace, "intent");

  assert.equal(result.status, "failed");
  assert.equal(result.blockers.some((item) => item.includes("source message message_missing is missing")), true);
});

test("gate engine rejects validation evidence ids that do not resolve", () => {
  const runId = "run_missing_validation_evidence";
  const trace = createTrace(runId, [
    { type: "run.started", id: "event_1", runId, task: "self-test", timestamp: 1 },
    { type: "validation.started", id: "event_2", runId, validationId: "validation_1", kind: "manual_review", targetId: runId, targetType: "run", timestamp: 2 },
    { type: "validation.finished", id: "event_3", runId, validationId: "validation_1", status: "passed", summary: "claimed pass", evidenceIds: ["evidence_missing"], timestamp: 3 },
    { type: "run.finished", id: "event_4", runId, status: "passed", timestamp: 4 }
  ]);

  const result = runFineCheck(trace, "evidence");

  assert.equal(result.status, "failed");
  assert.equal(result.blockers.some((item) => item.includes("validation validation_1 references missing evidence: evidence_missing")), true);
});

test("gate engine rejects reflections whose trigger does not resolve", () => {
  const runId = "run_missing_reflection_trigger";
  const trace = createTrace(runId, [
    { type: "run.started", id: "event_1", runId, task: "self-test", timestamp: 1 },
    {
      type: "reflection.created",
      id: "event_2",
      runId,
      reflectionId: "reflection_1",
      triggerType: "validation_failure",
      triggerId: "validation_missing",
      summary: "validation failed",
      rootCause: "unknown",
      correctionPlan: "rerun validation",
      targetEventIds: ["event_1"],
      timestamp: 2
    },
    { type: "run.finished", id: "event_3", runId, status: "passed", timestamp: 3 }
  ]);

  const result = runFineCheck(trace, "reflection");

  assert.equal(result.status, "failed");
  assert.equal(result.blockers.some((item) => item.includes("reflection reflection_1 trigger validation_failure:validation_missing is missing")), true);
});

test("gate engine rejects corrections whose evidence ids do not resolve", () => {
  const runId = "run_missing_correction_evidence";
  const trace = createTrace(runId, [
    { type: "run.started", id: "event_1", runId, task: "self-test", timestamp: 1 },
    { type: "validation.started", id: "event_2", runId, validationId: "validation_1", kind: "manual_review", targetId: runId, targetType: "run", timestamp: 2 },
    { type: "validation.finished", id: "event_3", runId, validationId: "validation_1", status: "failed", summary: "failed", evidenceIds: [], timestamp: 3 },
    {
      type: "reflection.created",
      id: "event_4",
      runId,
      reflectionId: "reflection_1",
      triggerType: "validation_failure",
      triggerId: "validation_1",
      summary: "validation failed",
      rootCause: "validation was skipped",
      correctionPlan: "rerun validation",
      targetEventIds: ["event_3"],
      timestamp: 4
    },
    { type: "correction.applied", id: "event_5", runId, correctionId: "correction_1", reflectionId: "reflection_1", targetType: "validation", targetId: "validation_1", summary: "reran validation", evidenceIds: ["evidence_missing"], timestamp: 5 },
    { type: "reflection.resolved", id: "event_6", runId, reflectionId: "reflection_1", resolution: "fixed", evidenceIds: ["evidence_missing"], timestamp: 6 },
    { type: "run.finished", id: "event_7", runId, status: "passed", timestamp: 7 }
  ]);

  const result = runFineCheck(trace, "correction");

  assert.equal(result.status, "failed");
  assert.equal(result.blockers.some((item) => item.includes("correction correction_1 references missing evidence: evidence_missing")), true);
});

function createTrace(runId, events) {
  const dom = projectAgentDOM(events);
  return new TraceRecorder(runId, { name: "fixture", adapter: "fixture" }).createTrace(events, dom);
}

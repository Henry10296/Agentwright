import assert from "node:assert/strict";
import test from "node:test";
import { TraceRecorder, evaluateCommitReadiness, projectAgentDOM, runFineCheck } from "../dist/index.js";

test("gate engine evaluates live DOM and trace with the same commit rules", () => {
  const runId = "run_gate_engine";
  const events = [
    { type: "run.started", id: "event_1", runId, task: "self-test", timestamp: 1 },
    { type: "intent.captured", id: "event_2", runId, intentId: "intent_1", summary: "validate before commit", userGoal: "validate", taskType: "validate", sourceMessageId: "message_1", confidence: "high", timestamp: 2 },
    { type: "success_criteria.created", id: "event_3", runId, criteriaId: "criteria_1", text: "validation evidence exists", kind: "validation", timestamp: 3 },
    { type: "success_criteria.status_changed", id: "event_4", runId, criteriaId: "criteria_1", status: "passed", evidenceIds: ["evidence_1"], timestamp: 4 },
    { type: "trajectory.started", id: "event_5", runId, trajectoryId: "trajectory_1", intentId: "intent_1", targetEventIds: ["event_2"], timestamp: 5 },
    {
      type: "trajectory.finding_created",
      id: "event_6",
      runId,
      findingId: "finding_1",
      trajectoryId: "trajectory_1",
      kind: "missing_validation",
      severity: "major",
      summary: "validation was missing before correction",
      targetEventIds: ["event_5"],
      evidenceIds: ["evidence_1"],
      timestamp: 6
    },
    { type: "trajectory.finished", id: "event_7", runId, trajectoryId: "trajectory_1", rating: "acceptable", summary: "needs reflection", timestamp: 7 },
    { type: "decision.proposed", id: "event_8", runId, decisionId: "decision_1", kind: "final_answer", payload: {}, timestamp: 8 },
    { type: "run.finished", id: "event_9", runId, status: "passed", timestamp: 9 }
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

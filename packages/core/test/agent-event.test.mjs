import assert from "node:assert/strict";
import test from "node:test";
import { assertAgentEvent } from "../dist/index.js";

test("AgentEvent requires id, runId, and timestamp", () => {
  assert.throws(
    () => assertAgentEvent({ type: "run.started", id: "", runId: "run_1", task: "task", timestamp: 1 }),
    /id is required/
  );

  assert.throws(
    () => assertAgentEvent({ type: "run.started", id: "event_1", runId: "", task: "task", timestamp: 1 }),
    /runId is required/
  );

  assert.throws(
    () => assertAgentEvent({ type: "run.started", id: "event_1", runId: "run_1", task: "task", timestamp: "1" }),
    /timestamp must be a number/
  );
});

test("AgentEvent rejects invalid type and missing target ids", () => {
  assert.throws(
    () => assertAgentEvent({ type: "unknown.event", id: "event_1", runId: "run_1", timestamp: 1 }),
    /type is invalid/
  );

  assert.throws(
    () => assertAgentEvent({ type: "tool_call.requested", id: "event_1", runId: "run_1", toolCallId: "", tool: "web_search", input: {}, timestamp: 1 }),
    /toolCallId is required/
  );

  assert.throws(
    () => assertAgentEvent({ type: "decision.proposed", id: "event_1", runId: "run_1", decisionId: "", kind: "final_answer", payload: {}, timestamp: 1 }),
    /decisionId is required/
  );

  assert.throws(
    () =>
      assertAgentEvent({
        type: "reflection.created",
        id: "event_1",
        runId: "run_1",
        reflectionId: "",
        triggerType: "contract_violation",
        triggerId: "violation_1",
        summary: "summary",
        rootCause: "root cause",
        correctionPlan: "plan",
        targetEventIds: [],
        timestamp: 1
      }),
    /reflectionId is required/
  );

  assert.throws(
    () =>
      assertAgentEvent({
        type: "correction.applied",
        id: "event_1",
        runId: "run_1",
        correctionId: "",
        reflectionId: "reflection_1",
        targetType: "validation",
        targetId: "validation_1",
        summary: "summary",
        evidenceIds: [],
        timestamp: 1
      }),
    /correctionId is required/
  );
});

test("AgentEvent returns valid events", () => {
  const event = { type: "run.started", id: "event_1", runId: "run_1", task: "task", timestamp: 1 };
  assert.equal(assertAgentEvent(event), event);
});

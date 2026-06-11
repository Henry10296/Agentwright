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

test("AgentEvent returns valid events", () => {
  const event = { type: "run.started", id: "event_1", runId: "run_1", task: "task", timestamp: 1 };
  assert.equal(assertAgentEvent(event), event);
});


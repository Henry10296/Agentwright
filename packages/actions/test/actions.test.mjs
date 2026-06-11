import assert from "node:assert/strict";
import test from "node:test";
import { AgentContext, createEventId } from "@agentwright/core";
import { getByDecision, getByToolCall } from "@agentwright/locator";
import { approve, commit } from "../dist/index.js";

test("approve timeout does not emit false approved event", async () => {
  const context = new AgentContext();
  const run = await context.newRun({
    name: "unconfirmed-approval",
    async start({ runId, controller }) {
      controller.emit({
        type: "tool_call.requested",
        id: createEventId(),
        runId,
        toolCallId: "tool_1",
        tool: "web_search",
        input: {},
        timestamp: Date.now()
      });
    }
  });

  await run.start("task");

  const locator = getByToolCall(() => run.snapshot(), "web_search", run);
  await assert.rejects(() => approve(locator, { timeout: 10 }), /toBeApproved timed out/);

  assert.equal(run.events.all().some((event) => event.type === "tool_call.approved"), false);
  assert.equal(run.trace().actions.some((action) => action.action === "approve" && action.status === "timed_out"), true);
});

test("commit timeout does not emit false committed event", async () => {
  const context = new AgentContext();
  const run = await context.newRun({
    name: "unconfirmed-commit",
    async start({ runId, controller }) {
      controller.emit({
        type: "decision.proposed",
        id: createEventId(),
        runId,
        decisionId: "decision_1",
        kind: "final_answer",
        payload: { text: "ready" },
        timestamp: Date.now()
      });
    }
  });

  await run.start("task");

  const locator = getByDecision(() => run.snapshot(), "final_answer", run);
  await assert.rejects(() => commit(locator, { timeout: 10 }), /toBeCommitted timed out/);

  assert.equal(run.events.all().some((event) => event.type === "decision.committed"), false);
  assert.equal(run.trace().actions.some((action) => action.action === "commit" && action.status === "timed_out"), true);
});


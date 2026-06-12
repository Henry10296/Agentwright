import assert from "node:assert/strict";
import test from "node:test";
import { AgentContext, AgentController, EventStore, createEventId } from "../dist/index.js";

test("finished rejects when adapter execution fails", async () => {
  const context = new AgentContext();
  const run = await context.newRun({
    name: "failing-adapter",
    async start() {
      throw new Error("adapter exploded");
    }
  });

  await run.start("task");

  await assert.rejects(() => run.finished({ timeout: 100 }), /adapter exploded/);
  assert.equal(run.events.all().some((event) => event.type === "run.finished" && event.status === "failed"), true);
});

test("finished keeps its timeout while waiting for adapter execution", async () => {
  const context = new AgentContext();
  const run = await context.newRun({
    name: "hanging-adapter",
    async start({ runId, controller }) {
      controller.emit({
        type: "run.finished",
        id: createEventId(),
        runId,
        status: "passed",
        timestamp: Date.now()
      });
      await new Promise(() => {});
    }
  });

  await run.start("task");

  await assert.rejects(() => run.finished({ timeout: 10 }), /AgentRun .* did not finish within/);
});

test("controller consumes matching commands once", async () => {
  const controller = new AgentController(new EventStore(), () => ({}));

  controller.enqueueCommand({
    type: "tool_call.approve",
    commandId: "command_1",
    runId: "run_1",
    toolCallId: "tool_1"
  });

  assert.equal(await controller.waitForApproval("tool_1", { timeout: 10 }), "approved");
  await assert.rejects(() => controller.waitForApproval("tool_1", { timeout: 10 }), /Timed out waiting for tool command tool_1/);
});

test("controller resolves only one future waiter per command", async () => {
  const controller = new AgentController(new EventStore(), () => ({}));
  const first = controller.waitForApproval("tool_1", { timeout: 100 });
  const second = controller.waitForApproval("tool_1", { timeout: 10 });

  controller.enqueueCommand({
    type: "tool_call.approve",
    commandId: "command_1",
    runId: "run_1",
    toolCallId: "tool_1"
  });

  assert.equal(await first, "approved");
  await assert.rejects(() => second, /Timed out waiting for tool command tool_1/);
});

test("send enqueues a command without appending a confirmed message event", async () => {
  const context = new AgentContext();
  const run = await context.newRun({
    name: "message-adapter",
    async start() {}
  });

  await run.start("task");
  await run.send("hello");

  const command = await run.controller.waitForCommand("message.send", (item) => item.message === "hello", { timeout: 10 });
  assert.equal(command.message, "hello");
  assert.equal(run.events.all().some((event) => event.type === "message.sent" && event.content === "hello"), false);
});

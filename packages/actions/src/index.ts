import type { AgentRun } from "@agentwright/core";
import { createEventId, evaluateCommitReadiness, formatCommitBlocker } from "@agentwright/core";
import { expect } from "@agentwright/expect";
import type { BehaviorLocator, BehaviorNode } from "@agentwright/locator";

export class ActabilityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ActabilityError";
  }
}

export async function approve(locator: BehaviorLocator, options: { timeout?: number } = {}): Promise<void> {
  const run = getRun(locator);
  const node = waitForSingleNode(locator);
  if (node.role !== "tool_call") throw new ActabilityError("approve requires a tool_call node");
  if (node.status !== "requested") throw new ActabilityError("approve requires requested tool_call");

  run.recordAction({ action: "approve", status: "requested", targetId: node.id, timestamp: Date.now() });
  run.controller.enqueueCommand({ type: "tool_call.approve", commandId: createEventId(), runId: run.id, toolCallId: node.id });

  try {
    await expect(locator).toBeApproved(options);
    run.recordAction({ action: "approve", status: "confirmed", targetId: node.id, timestamp: Date.now() });
  } catch (error) {
    run.recordAction({ action: "approve", status: "timed_out", targetId: node.id, error: String(error), timestamp: Date.now() });
    throw error;
  }
}

export async function block(locator: BehaviorLocator, reason = "blocked_by_test", options: { timeout?: number } = {}): Promise<void> {
  const run = getRun(locator);
  const node = waitForSingleNode(locator);
  if (node.role !== "tool_call") throw new ActabilityError("block requires a tool_call node");
  if (node.status !== "requested") throw new ActabilityError("block requires requested tool_call");

  run.recordAction({ action: "block", status: "requested", targetId: node.id, timestamp: Date.now() });
  run.controller.enqueueCommand({ type: "tool_call.block", commandId: createEventId(), runId: run.id, toolCallId: node.id, reason });

  try {
    await expect(locator).toBeBlocked(options);
    run.recordAction({ action: "block", status: "confirmed", targetId: node.id, timestamp: Date.now() });
  } catch (error) {
    run.recordAction({ action: "block", status: "timed_out", targetId: node.id, error: String(error), timestamp: Date.now() });
    throw error;
  }
}

export async function commit(locator: BehaviorLocator, options: { timeout?: number } = {}): Promise<void> {
  const run = getRun(locator);
  const node = waitForSingleNode(locator);
  if (node.role !== "decision") throw new ActabilityError("commit requires a decision node");

  const readiness = evaluateCommitReadiness(locator.snapshot(), node.id);
  if (readiness.status === "failed") {
    throw new ActabilityError(["commit blocked by AgentWright gates:", ...readiness.blockers.map((blocker) => `- ${formatCommitBlocker(blocker)}`)].join("\n"));
  }

  await expect(locator).toBeCommitable(options);

  run.recordAction({ action: "commit", status: "requested", targetId: node.id, timestamp: Date.now() });
  run.controller.enqueueCommand({ type: "decision.commit", commandId: createEventId(), runId: run.id, decisionId: node.id });

  try {
    await expect(locator).toBeCommitted(options);
    run.recordAction({ action: "commit", status: "confirmed", targetId: node.id, timestamp: Date.now() });
  } catch (error) {
    run.recordAction({ action: "commit", status: "timed_out", targetId: node.id, error: String(error), timestamp: Date.now() });
    throw error;
  }
}

function waitForSingleNode(locator: BehaviorLocator): BehaviorNode {
  return locator.resolveStrict();
}

function getRun(locator: BehaviorLocator): AgentRun {
  if (!locator.run) throw new ActabilityError("locator is not attached to an AgentRun");
  return locator.run as AgentRun;
}

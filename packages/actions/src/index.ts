import type { AgentDOM, AgentRun } from "@agentwright/core";
import { createEventId } from "@agentwright/core";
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

  const blockers = analyzeCommitBlockers(locator.snapshot(), node.id);
  if (blockers.length > 0) {
    throw new ActabilityError(["commit blocked by AgentWright gates:", ...blockers.map((blocker) => `- ${blocker}`)].join("\n"));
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

function analyzeCommitBlockers(dom: AgentDOM, decisionId: string): string[] {
  const blockers: string[] = [];
  const evidence = (ids: string[]) => (ids.length > 0 ? ids.join(",") : "none");
  const decision = dom.decisions.find((item) => item.id === decisionId);
  if (!decision) blockers.push(`decision:${decisionId}; trace=decisions:${decisionId}; evidence=none; reason=decision not found`);
  if (decision && decision.status !== "proposed") blockers.push(`decision:${decision.id}; trace=decisions:${decision.id}; evidence=none; reason=decision is ${decision.status}`);

  for (const finding of dom.trajectoryFindings) {
    if ((finding.severity === "blocking" || finding.severity === "major") && !hasResolvedReflection(dom, "trajectory_finding", finding.id)) {
      const blockerType = finding.severity === "blocking" ? "blockingFinding" : "trajectoryFinding";
      blockers.push(
        `${blockerType}:${finding.id}; trace=trajectoryFindings:${finding.id}; evidence=${evidence(finding.evidenceIds)}; reason=${finding.summary}; fix=record resolved reflection and correction`
      );
    }
  }
  for (const trajectory of dom.trajectories) {
    if (trajectory.rating === "bad") {
      blockers.push(`badTrajectory:${trajectory.id}; trace=trajectories:${trajectory.id}; evidence=none; reason=trajectory rating is bad`);
    }
    if (trajectory.status !== "finished" || !trajectory.rating) {
      blockers.push(`unfinishedTrajectory:${trajectory.id}; trace=trajectories:${trajectory.id}; evidence=none; reason=trajectory is not finished`);
    }
  }
  for (const constraint of dom.constraints) {
    if (constraint.status === "open" || constraint.status === "violated") {
      blockers.push(
        `violatedConstraint:${constraint.id}; trace=constraints:${constraint.id}; evidence=${evidence(constraint.evidenceIds)}; reason=constraint is ${constraint.status}`
      );
    }
  }
  for (const criteria of dom.successCriteria) {
    if (criteria.status === "open" || criteria.status === "failed" || criteria.status === "blocked") {
      blockers.push(
        `failedSuccessCriteria:${criteria.id}; trace=successCriteria:${criteria.id}; evidence=${evidence(criteria.evidenceIds)}; reason=success criteria is ${criteria.status}`
      );
    }
  }
  for (const feedback of dom.feedback) {
    if (feedback.severity === "major" && feedback.status !== "closed" && feedback.decision !== "defer") {
      blockers.push(
        `majorFeedback:${feedback.id}; trace=feedback:${feedback.id}; evidence=${evidence(feedback.evidenceIds)}; reason=major feedback is not fixed or deferred`
      );
    }
    if (feedback.severity === "blocking" && feedback.status !== "closed") {
      blockers.push(
        `blockingFeedback:${feedback.id}; trace=feedback:${feedback.id}; evidence=${evidence(feedback.evidenceIds)}; reason=blocking feedback is not closed`
      );
    }
  }
  for (const reflection of dom.reflections) {
    if (reflection.status !== "resolved") {
      blockers.push(`reflection:${reflection.id}; trace=reflections:${reflection.id}; evidence=${evidence(reflection.evidenceIds)}; reason=reflection is ${reflection.status}`);
    }
    if (reflection.correctionIds.length === 0) {
      blockers.push(`reflectionCorrection:${reflection.id}; trace=reflections:${reflection.id}; evidence=none; reason=reflection has no correction`);
    }
  }
  for (const correction of dom.corrections) {
    if (correction.evidenceIds.length === 0) {
      blockers.push(`correctionEvidence:${correction.id}; trace=corrections:${correction.id}; evidence=none; reason=correction has no evidence`);
    }
  }
  for (const violation of dom.contractViolations) {
    if (violation.severity === "major" || violation.severity === "blocking") {
      const gate = violation.gateId ? `; gate=${violation.gateId}` : "";
      const checkpoint = violation.checkpointId ? `; checkpoint=${violation.checkpointId}` : "";
      blockers.push(
        `contractViolation:${violation.id}; contract=${violation.contractId}${gate}${checkpoint}; trace=contractViolations:${violation.id}; targetEvents=${evidence(violation.targetEventIds)}; reason=${violation.reason}; fix=${violation.suggestedFix}`
      );
    }
  }
  for (const checkpoint of dom.contractCheckpoints) {
    if (checkpoint.status !== "satisfied") {
      blockers.push(
        `contractCheckpoint:${checkpoint.id}; contract=${checkpoint.contractId}; trace=contractCheckpoints:${checkpoint.id}; targetEvents=${evidence(checkpoint.targetEventIds)}; reason=checkpoint is ${checkpoint.status}`
      );
    }
  }
  for (const gate of dom.contractGates) {
    if (gate.status === "failed" || gate.status === "blocked") {
      blockers.push(
        `contractGate:${gate.id}; contract=${gate.contractId}; trace=contractGates:${gate.id}; violations=${evidence(gate.violationIds)}; targetEvents=${evidence(gate.targetEventIds)}; reason=${gate.summary ?? `gate is ${gate.status}`}`
      );
    }
    if (gate.before === "commit" && gate.status !== "passed") {
      blockers.push(
        `contractCommitGate:${gate.id}; contract=${gate.contractId}; trace=contractGates:${gate.id}; violations=${evidence(gate.violationIds)}; targetEvents=${evidence(gate.targetEventIds)}; reason=commit gate is ${gate.status}`
      );
    }
  }
  if (dom.intents.length > 0 || dom.constraints.length > 0 || dom.successCriteria.length > 0 || dom.plans.length > 0) {
    if (dom.trajectories.length === 0) {
      blockers.push("missingTrajectory:trajectory_quality; trace=trajectories; evidence=none; reason=v0.0.3 quality gate has no trajectory");
    }
  }

  return blockers;
}

function hasResolvedReflection(dom: AgentDOM, triggerType: string, triggerId: string): boolean {
  const reflection = dom.reflections.find((item) => item.triggerType === triggerType && item.triggerId === triggerId);
  if (!reflection || reflection.status !== "resolved" || reflection.evidenceIds.length === 0 || reflection.correctionIds.length === 0) return false;
  return reflection.correctionIds.every((id) => dom.corrections.some((correction) => correction.id === id && correction.evidenceIds.length > 0));
}

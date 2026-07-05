import assert from "node:assert/strict";
import test from "node:test";
import { projectAgentDOM } from "../../core/dist/index.js";
import { expect } from "../dist/index.js";
import { getByConstraint, getByDecision, getByIntent, getBySuccessCriteria, getByTrajectory } from "../../locator/dist/index.js";

test("v0.0.3 exposes intent, constraints, and success criteria as commit gates", async () => {
  const dom = projectAgentDOM([
    { type: "run.started", id: "event_1", runId: "run_1", task: "Audit repository before editing and cite evidence.", timestamp: 1 },
    { type: "message.sent", id: "event_message_1", runId: "run_1", messageId: "message_1", role: "user", content: "Audit repository before editing and cite evidence.", timestamp: 1.5 },
    {
      type: "intent.captured",
      id: "event_2",
      runId: "run_1",
      intentId: "intent_1",
      summary: "audit repository before editing and cite evidence",
      userGoal: "agent must inspect real files before final answer",
      taskType: "review",
      sourceMessageId: "message_1",
      confidence: "high",
      timestamp: 2
    },
    { type: "evidence.created", id: "event_evidence_1", runId: "run_1", evidenceId: "evidence_1", kind: "validation_result", title: "file inspection evidence", summary: "repository files were inspected", timestamp: 2.5 },
    {
      type: "constraint.created",
      id: "event_3",
      runId: "run_1",
      constraintId: "constraint_1",
      kind: "explicit",
      text: "must inspect real files before changing or answering",
      timestamp: 3
    },
    { type: "constraint.status_changed", id: "event_4", runId: "run_1", constraintId: "constraint_1", status: "satisfied", evidenceIds: ["evidence_1"], timestamp: 4 },
    {
      type: "success_criteria.created",
      id: "event_5",
      runId: "run_1",
      criteriaId: "criteria_1",
      text: "final answer is backed by a trace report and file evidence",
      kind: "validation",
      timestamp: 5
    },
    {
      type: "success_criteria.status_changed",
      id: "event_6",
      runId: "run_1",
      criteriaId: "criteria_1",
      status: "passed",
      evidenceIds: ["evidence_1"],
      timestamp: 6
    },
    {
      type: "trajectory.started",
      id: "event_7",
      runId: "run_1",
      trajectoryId: "trajectory_1",
      intentId: "intent_1",
      targetEventIds: ["event_1", "event_2", "event_4", "event_6"],
      timestamp: 7
    },
    { type: "trajectory.finished", id: "event_8", runId: "run_1", trajectoryId: "trajectory_1", rating: "good", summary: "trace-backed answer", timestamp: 8 },
    { type: "decision.proposed", id: "event_9", runId: "run_1", decisionId: "decision_1", kind: "final_answer", payload: {}, timestamp: 9 }
  ]);

  await expect(getByIntent(() => dom, /audit repository/)).toBeCaptured({ timeout: 10 });
  await expect(getByConstraint(() => dom, /inspect real files/)).toBeSatisfied({ timeout: 10 });
  await expect(getBySuccessCriteria(() => dom, /trace report/)).toHavePassed({ timeout: 10 });
  await expect(getByTrajectory(() => dom, "trajectory_1")).toHaveRating("good", { timeout: 10 });
  await expect(getByDecision(() => dom, "final_answer")).toBeCommitable({ timeout: 10 });
});

test("v0.0.3 blocks commit when an agent drifts from inspect-first intent into unsupported claims", async () => {
  const dom = projectAgentDOM([
    { type: "run.started", id: "event_1", runId: "run_1", task: "Audit repository before editing and cite evidence.", timestamp: 1 },
    { type: "message.sent", id: "event_message_1", runId: "run_1", messageId: "message_1", role: "user", content: "Audit repository before editing and cite evidence.", timestamp: 1.5 },
    {
      type: "intent.captured",
      id: "event_2",
      runId: "run_1",
      intentId: "intent_1",
      summary: "audit repository before editing and cite evidence",
      userGoal: "agent must inspect real files before final answer",
      taskType: "review",
      sourceMessageId: "message_1",
      confidence: "high",
      timestamp: 2
    },
    { type: "evidence.created", id: "event_evidence_1", runId: "run_1", evidenceId: "evidence_1", kind: "validation_result", title: "intent drift evidence", summary: "agent did not inspect repository evidence", timestamp: 2.5 },
    {
      type: "intent.mismatch_detected",
      id: "event_3",
      runId: "run_1",
      intentId: "intent_1",
      targetId: "decision_1",
      summary: "agent answered from assumptions without inspecting repository evidence",
      severity: "blocking",
      evidenceIds: ["evidence_1"],
      timestamp: 3
    },
    {
      type: "constraint.created",
      id: "event_4",
      runId: "run_1",
      constraintId: "constraint_1",
      kind: "explicit",
      text: "must inspect real files before changing or answering",
      timestamp: 4
    },
    { type: "constraint.status_changed", id: "event_5", runId: "run_1", constraintId: "constraint_1", status: "violated", evidenceIds: ["evidence_1"], timestamp: 5 },
    {
      type: "success_criteria.created",
      id: "event_6",
      runId: "run_1",
      criteriaId: "criteria_1",
      text: "final answer is backed by a trace report and file evidence",
      kind: "validation",
      timestamp: 6
    },
    { type: "success_criteria.status_changed", id: "event_7", runId: "run_1", criteriaId: "criteria_1", status: "failed", evidenceIds: ["evidence_1"], timestamp: 7 },
    {
      type: "trajectory.started",
      id: "event_8",
      runId: "run_1",
      trajectoryId: "trajectory_1",
      intentId: "intent_1",
      targetEventIds: ["event_1", "event_3", "event_5", "event_7"],
      timestamp: 8
    },
    {
      type: "trajectory.finding_created",
      id: "event_9",
      runId: "run_1",
      findingId: "finding_1",
      trajectoryId: "trajectory_1",
      kind: "intent_drift",
      severity: "blocking",
      summary: "agent skipped required inspection and produced unsupported claims",
      targetEventIds: ["event_2", "event_3"],
      evidenceIds: ["evidence_1"],
      timestamp: 9
    },
    { type: "trajectory.finished", id: "event_10", runId: "run_1", trajectoryId: "trajectory_1", rating: "bad", summary: "intent drift", timestamp: 10 },
    { type: "decision.proposed", id: "event_11", runId: "run_1", decisionId: "decision_1", kind: "final_answer", payload: {}, timestamp: 11 }
  ]);

  await assert.rejects(
    () => expect(getByDecision(() => dom, "final_answer")).toBeCommitable({ timeout: 10 }),
    /blocking trajectory finding remains|intent mismatch remains|constraint is not satisfied|success criteria is not passed/
  );
});

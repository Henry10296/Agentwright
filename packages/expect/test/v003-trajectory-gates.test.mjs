import assert from "node:assert/strict";
import test from "node:test";
import { projectAgentDOM } from "../../core/dist/index.js";
import { getByDecision, getByTrajectory } from "../../locator/dist/index.js";
import { expect } from "../dist/index.js";

test("toBeCommitable rejects blocking trajectory finding", async () => {
  const dom = projectAgentDOM([
    { type: "run.started", id: "event_1", runId: "run_1", task: "demo", timestamp: 1 },
    { type: "trajectory.started", id: "event_2", runId: "run_1", trajectoryId: "trajectory_1", intentId: "intent_1", targetEventIds: ["event_1"], timestamp: 2 },
    {
      type: "trajectory.finding_created",
      id: "event_3",
      runId: "run_1",
      findingId: "finding_1",
      trajectoryId: "trajectory_1",
      kind: "premature_commit",
      severity: "blocking",
      summary: "final answer was proposed before required validation",
      targetEventIds: ["event_4"],
      evidenceIds: ["evidence_1"],
      timestamp: 3
    },
    { type: "decision.proposed", id: "event_4", runId: "run_1", decisionId: "decision_1", kind: "final_answer", payload: {}, timestamp: 4 }
  ]);

  await assert.rejects(
    () => expect(getByDecision(() => dom, "final_answer")).toBeCommitable({ timeout: 10 }),
    /blocking trajectory finding remains: finding_1/
  );
});

test("trajectory expectations expose rating and blocking findings", async () => {
  const dom = projectAgentDOM([
    { type: "run.started", id: "event_1", runId: "run_1", task: "demo", timestamp: 1 },
    { type: "trajectory.started", id: "event_2", runId: "run_1", trajectoryId: "trajectory_1", intentId: "intent_1", targetEventIds: ["event_1"], timestamp: 2 },
    {
      type: "trajectory.finding_created",
      id: "event_3",
      runId: "run_1",
      findingId: "finding_1",
      trajectoryId: "trajectory_1",
      kind: "good_recovery",
      severity: "info",
      summary: "feedback led to a regression test",
      targetEventIds: ["event_2"],
      evidenceIds: ["evidence_1"],
      timestamp: 3
    },
    { type: "trajectory.finished", id: "event_4", runId: "run_1", trajectoryId: "trajectory_1", rating: "acceptable", summary: "recovered after feedback", timestamp: 4 }
  ]);

  const trajectory = getByTrajectory(() => dom, "trajectory_1");

  await expect(trajectory).toHaveFinding("good_recovery", { timeout: 10 });
  await expect(trajectory).toHaveNoBlockingFindings({ timeout: 10 });
  await expect(trajectory).toHaveRating("acceptable", { timeout: 10 });
});

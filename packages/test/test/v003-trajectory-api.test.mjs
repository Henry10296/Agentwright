import { test, expect } from "../dist/index.js";

test("test runtime exposes v0.0.3 trajectory locators", async ({ aw }) => {
  const context = await aw.newContext();
  const run = await context.newRun({
    name: "trajectory-api-fixture",
    async start({ runId, controller }) {
      controller.emit({ type: "intent.captured", id: "event_1", runId, intentId: "intent_1", summary: "audit", userGoal: "trace-backed answer", taskType: "review", sourceMessageId: "message_1", confidence: "high", timestamp: 1 });
      controller.emit({ type: "success_criteria.created", id: "event_2", runId, criteriaId: "criteria_1", text: "trajectory can be located", kind: "trajectory", timestamp: 2 });
      controller.emit({ type: "success_criteria.status_changed", id: "event_3", runId, criteriaId: "criteria_1", status: "passed", evidenceIds: [], timestamp: 3 });
      controller.emit({ type: "trajectory.started", id: "event_4", runId, trajectoryId: "trajectory_1", intentId: "intent_1", targetEventIds: ["event_1", "event_3"], timestamp: 4 });
      controller.emit({ type: "trajectory.finding_created", id: "event_5", runId, findingId: "finding_1", trajectoryId: "trajectory_1", kind: "efficient_path", severity: "info", summary: "observable path is direct", targetEventIds: ["event_1", "event_3"], evidenceIds: [], timestamp: 5 });
      controller.emit({ type: "trajectory.finished", id: "event_6", runId, trajectoryId: "trajectory_1", rating: "good", summary: "direct path", timestamp: 6 });
      controller.emit({ type: "run.finished", id: "event_7", runId, status: "passed", timestamp: 7 });
    }
  });

  await run.start("Audit the trajectory locator API.");
  await expect(run.getByTrajectory("trajectory_1")).toHaveRating("good", { timeout: 10 });
  await expect(run.getByTrajectoryFinding("efficient_path")).toHaveFinding("efficient_path", { timeout: 10 });
  await run.finished();
});

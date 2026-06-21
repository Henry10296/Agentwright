import assert from "node:assert/strict";
import test from "node:test";
import { heuristicTrajectoryReviewer, projectAgentDOM } from "../dist/index.js";

test("heuristicTrajectoryReviewer generates trajectory events with target event coverage", () => {
  const runId = "run_1";
  const events = [
    { type: "run.started", id: "event_1", runId, task: "Audit repository before editing.", timestamp: 1 },
    { type: "message.sent", id: "event_2", runId, messageId: "message_1", role: "user", content: "Audit repository before editing.", timestamp: 2 },
    {
      type: "intent.captured",
      id: "event_3",
      runId,
      intentId: "intent_1",
      summary: "audit repository before editing",
      userGoal: "ground the final answer in observable files",
      taskType: "review",
      sourceMessageId: "message_1",
      confidence: "high",
      timestamp: 3
    },
    { type: "success_criteria.created", id: "event_4", runId, criteriaId: "criteria_1", text: "final answer has trace evidence", kind: "validation", timestamp: 4 },
    { type: "success_criteria.status_changed", id: "event_5", runId, criteriaId: "criteria_1", status: "passed", evidenceIds: [], timestamp: 5 }
  ];
  const dom = projectAgentDOM(events);
  const review = heuristicTrajectoryReviewer.review({ runId, events, dom, intentId: "intent_1", timestamp: 10 });
  const reviewedDom = projectAgentDOM([...events, ...review.events]);

  assert.equal(review.rating, "good");
  assert.equal(reviewedDom.trajectories.length, 1);
  assert.deepEqual(reviewedDom.trajectories[0].targetEventIds, events.map((event) => event.id));
  assert.equal(reviewedDom.trajectoryFindings[0].kind, "efficient_path");
  assert.equal(reviewedDom.trajectoryFindings[0].evidenceIds.length, 1);
});

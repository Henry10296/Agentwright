import assert from "node:assert/strict";
import test from "node:test";
import { projectAgentDOM } from "../../core/dist/index.js";
import { getByDecision, getByFeedback } from "../../locator/dist/index.js";
import { expect } from "../dist/index.js";

test("toBeCommitable rejects artifact without validation", async () => {
  const dom = projectAgentDOM([
    { type: "run.started", id: "event_1", runId: "run_1", task: "demo", timestamp: 1 },
    { type: "artifact.created", id: "event_2", runId: "run_1", artifactId: "artifact_1", kind: "html", path: "demo.html", name: "demo.html", source: "model", sha256: "abc", sizeBytes: 10, timestamp: 2 },
    { type: "decision.proposed", id: "event_3", runId: "run_1", decisionId: "decision_1", kind: "final_answer", payload: {}, timestamp: 3 }
  ]);

  await assert.rejects(
    () => expect(getByDecision(() => dom, "final_answer")).toBeCommitable({ timeout: 10 }),
    /artifacts exist without validations/
  );
});

test("toBeCommitable rejects validation without evidence bundle", async () => {
  const dom = projectAgentDOM([
    { type: "run.started", id: "event_1", runId: "run_1", task: "demo", timestamp: 1 },
    { type: "artifact.created", id: "event_2", runId: "run_1", artifactId: "artifact_1", kind: "html", path: "demo.html", name: "demo.html", source: "model", sha256: "abc", sizeBytes: 10, timestamp: 2 },
    { type: "validation.started", id: "event_3", runId: "run_1", validationId: "validation_1", kind: "html.syntax", targetId: "artifact_1", targetType: "artifact", timestamp: 3 },
    { type: "validation.finished", id: "event_4", runId: "run_1", validationId: "validation_1", status: "passed", summary: "passed", evidenceIds: [], timestamp: 4 },
    { type: "decision.proposed", id: "event_5", runId: "run_1", decisionId: "decision_1", kind: "final_answer", payload: {}, timestamp: 5 }
  ]);

  await assert.rejects(
    () => expect(getByDecision(() => dom, "final_answer")).toBeCommitable({ timeout: 10 }),
    /validation missing evidence/
  );
});

test("toBeCommitable rejects fix_now feedback without regression", async () => {
  const dom = projectAgentDOM([
    { type: "run.started", id: "event_1", runId: "run_1", task: "demo", timestamp: 1 },
    { type: "artifact.created", id: "event_2", runId: "run_1", artifactId: "artifact_1", kind: "html", path: "demo.html", name: "demo.html", source: "model", sha256: "abc", sizeBytes: 10, timestamp: 2 },
    { type: "validation.started", id: "event_3", runId: "run_1", validationId: "validation_1", kind: "html.syntax", targetId: "artifact_1", targetType: "artifact", timestamp: 3 },
    { type: "evidence.created", id: "event_4", runId: "run_1", evidenceId: "evidence_1", kind: "validation_result", title: "syntax", summary: "passed", timestamp: 4 },
    { type: "validation.finished", id: "event_5", runId: "run_1", validationId: "validation_1", status: "passed", summary: "passed", evidenceIds: ["evidence_1"], timestamp: 5 },
    { type: "evidence.created", id: "event_6", runId: "run_1", evidenceId: "evidence_feedback", kind: "manual_note", title: "feedback", summary: "unclear", timestamp: 6 },
    { type: "feedback.received", id: "event_7", runId: "run_1", feedbackId: "feedback_1", source: "tester", summary: "unclear", severity: "major", evidenceIds: ["evidence_feedback"], timestamp: 7 },
    { type: "feedback.triaged", id: "event_8", runId: "run_1", feedbackId: "feedback_1", category: "ux", decision: "fix_now", reason: "unclear", timestamp: 8 },
    { type: "decision.proposed", id: "event_9", runId: "run_1", decisionId: "decision_1", kind: "final_answer", payload: {}, timestamp: 9 }
  ]);

  await assert.rejects(
    () => expect(getByDecision(() => dom, "final_answer")).toBeCommitable({ timeout: 10 }),
    /fix_now feedback is not closed/
  );
});

test("toHaveRegression rejects failed regression validation", async () => {
  const dom = projectAgentDOM([
    { type: "run.started", id: "event_1", runId: "run_1", task: "demo", timestamp: 1 },
    { type: "evidence.created", id: "event_2", runId: "run_1", evidenceId: "evidence_feedback", kind: "manual_note", title: "feedback", summary: "unclear", timestamp: 2 },
    { type: "feedback.received", id: "event_3", runId: "run_1", feedbackId: "feedback_1", source: "tester", summary: "unclear", severity: "major", evidenceIds: ["evidence_feedback"], timestamp: 3 },
    { type: "feedback.triaged", id: "event_4", runId: "run_1", feedbackId: "feedback_1", category: "ux", decision: "fix_now", reason: "unclear", timestamp: 4 },
    { type: "validation.started", id: "event_5", runId: "run_1", validationId: "validation_regression", kind: "html.contains_controls_text", targetId: "feedback_1", targetType: "feedback", timestamp: 5 },
    { type: "evidence.created", id: "event_6", runId: "run_1", evidenceId: "evidence_regression", kind: "validation_result", title: "regression", summary: "failed", timestamp: 6 },
    { type: "validation.finished", id: "event_7", runId: "run_1", validationId: "validation_regression", status: "failed", summary: "failed", evidenceIds: ["evidence_regression"], timestamp: 7 },
    { type: "feedback.regression_added", id: "event_8", runId: "run_1", feedbackId: "feedback_1", testName: "regression", file: "test.mjs", validationId: "validation_regression", evidenceIds: ["evidence_regression"], timestamp: 8 }
  ]);

  await assert.rejects(
    () => expect(getByFeedback(() => dom, /unclear/)).toHaveRegression({ timeout: 10 }),
    /regression validation did not pass/
  );
});

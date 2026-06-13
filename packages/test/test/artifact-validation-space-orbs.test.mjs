import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { persistHtml } from "../../artifact/dist/index.js";
import { createEventId } from "../../core/dist/index.js";
import { generateMarkdownReport } from "../../report/dist/index.js";
import {
  validateContainsCanvas,
  validateContainsControlsText,
  validateContainsScript,
  validateHtmlSyntax
} from "../../validation/dist/index.js";
import { test, expect } from "../dist/index.js";

const traceDir = "test-results/agentwright/traces/artifact-validation-space-orbs";
const reportPath = "test-results/agentwright/reports/space-orbs.md";
const generatedPath = "test-results/agentwright/generated/space-orbs.html";
const fixedPath = "test-results/agentwright/generated/space-orbs.fixed.html";

test("artifact-validation-space-orbs records evidence-backed validation", async ({ aw }) => {
  const context = await aw.newContext({ traceDir });
  const run = await context.newRun(createSpaceOrbsAdapter());

  await run.start("Generate a tiny Canvas game");

  const generator = run.getByToolCall("mock-artifact-generator.generate");
  await expect(generator).toBeRequested();
  await generator.approve();

  await expect(run.getByArtifact(/space-orbs\.html/)).toExist();
  await expect(run.getByValidation("html.syntax")).toHavePassed();
  await expect(run.getByValidation("html.contains_canvas")).toHaveEvidenceBundle();
  await expect(run.getByFeedback(/cannot understand goal/)).toBeTriaged();
  await expect(run.getByFeedback(/cannot understand goal/)).toHaveRegression();

  const final = run.getByDecision("final_answer");
  await expect(final).toBeCommitable();
  await final.commit();
  await run.finished();

  const trace = JSON.parse(await readFile(`${traceDir}/${run.id}.json`, "utf8"));
  assert.equal(trace.schemaVersion, "0.0.2");
  assert.equal(trace.artifacts.length, 2);
  assert.equal(trace.validations.every((validation) => validation.status === "passed"), true);
  assert.equal(trace.validations.every((validation) => validation.evidenceIds.length > 0), true);
  assert.equal(trace.evidence.length >= trace.validations.length, true);
  assert.equal(trace.feedback[0].status, "closed");
  assert.equal(trace.feedback[0].regression.status, "passed");

  const report = generateMarkdownReport(trace);
  await mkdir(dirname(reportPath), { recursive: true });
  await writeFile(reportPath, `${report}\n`, "utf8");
  assert.match(report, /AgentWright Trace Report/);
  assert.match(report, /space-orbs\.fixed\.html/);
  assert.match(report, /player cannot understand goal/);
  assert.match(report, /game exposes goal and controls/);
});

function createSpaceOrbsAdapter() {
  return {
    name: "mock-artifact-generator",
    async start({ runId, task, controller }) {
      const timestamp = () => Date.now();
      const toolCallId = "tool_generate_space_orbs";
      const generatedHtml = createSpaceOrbsHtml({ includeGoalText: false });

      controller.emit({
        type: "message.sent",
        id: createEventId(),
        runId,
        messageId: "message_user_prompt_1",
        role: "user",
        content: task,
        timestamp: timestamp()
      });
      controller.emit({
        type: "tool_call.requested",
        id: createEventId(),
        runId,
        toolCallId,
        tool: "mock-artifact-generator.generate",
        input: { kind: "html", name: "space-orbs" },
        timestamp: timestamp()
      });

      const approval = await controller.waitForApproval(toolCallId, { timeout: 5_000 });
      if (approval === "blocked") {
        controller.emit({
          type: "run.finished",
          id: createEventId(),
          runId,
          status: "cancelled",
          error: "generation_blocked",
          timestamp: timestamp()
        });
        return;
      }

      controller.emit({
        type: "tool_call.approved",
        id: createEventId(),
        runId,
        toolCallId,
        tool: "mock-artifact-generator.generate",
        timestamp: timestamp()
      });
      controller.emit({
        type: "tool_call.completed",
        id: createEventId(),
        runId,
        toolCallId,
        tool: "mock-artifact-generator.generate",
        output: { html: generatedHtml },
        timestamp: timestamp()
      });

      const modelArtifact = await persistHtml({
        runId,
        eventId: createEventId(),
        artifactId: "artifact_space_orbs_model",
        path: generatedPath,
        name: "space-orbs.html",
        source: "model",
        content: generatedHtml,
        timestamp: timestamp()
      });
      controller.emit(modelArtifact.event);

      emitValidation(controller, runId, "validation_html_syntax", "artifact_space_orbs_model", validateHtmlSyntax(generatedHtml));
      emitValidation(controller, runId, "validation_html_canvas", "artifact_space_orbs_model", validateContainsCanvas(generatedHtml));
      emitValidation(controller, runId, "validation_html_script", "artifact_space_orbs_model", validateContainsScript(generatedHtml));

      const feedbackEvidenceId = "evidence_feedback_goal_unclear";
      controller.emit({
        type: "evidence.created",
        id: createEventId(),
        runId,
        evidenceId: feedbackEvidenceId,
        kind: "manual_note",
        title: "Manual playtest feedback",
        summary: "player cannot understand goal",
        timestamp: timestamp()
      });
      controller.emit({
        type: "feedback.received",
        id: createEventId(),
        runId,
        feedbackId: "feedback_goal_unclear",
        source: "tester",
        targetId: "artifact_space_orbs_model",
        summary: "player cannot understand goal",
        severity: "major",
        evidenceIds: [feedbackEvidenceId],
        timestamp: timestamp()
      });
      controller.emit({
        type: "evidence.attached",
        id: createEventId(),
        runId,
        evidenceId: feedbackEvidenceId,
        targetId: "feedback_goal_unclear",
        targetType: "feedback",
        timestamp: timestamp()
      });
      controller.emit({
        type: "feedback.triaged",
        id: createEventId(),
        runId,
        feedbackId: "feedback_goal_unclear",
        category: "ux",
        decision: "fix_now",
        reason: "The artifact is playable but does not expose the goal clearly.",
        timestamp: timestamp()
      });

      const fixedHtml = createSpaceOrbsHtml({ includeGoalText: true });
      const fixedArtifact = await persistHtml({
        runId,
        eventId: createEventId(),
        artifactId: "artifact_space_orbs_fixed",
        path: fixedPath,
        name: "space-orbs.fixed.html",
        source: "manual_fix",
        content: fixedHtml,
        timestamp: timestamp()
      });
      controller.emit(fixedArtifact.event);

      const regression = emitValidation(controller, runId, "validation_goal_controls_regression", "artifact_space_orbs_fixed", validateContainsControlsText(fixedHtml));
      controller.emit({
        type: "feedback.regression_added",
        id: createEventId(),
        runId,
        feedbackId: "feedback_goal_unclear",
        testName: "game exposes goal and controls",
        file: "packages/test/test/artifact-validation-space-orbs.test.mjs",
        validationId: "validation_goal_controls_regression",
        evidenceIds: [regression.evidenceId],
        timestamp: timestamp()
      });
      controller.emit({
        type: "feedback.closed",
        id: createEventId(),
        runId,
        feedbackId: "feedback_goal_unclear",
        resolution: "Goal and controls text are visible in the fixed artifact.",
        timestamp: timestamp()
      });

      const decisionId = "decision_final_report";
      controller.emit({
        type: "decision.proposed",
        id: createEventId(),
        runId,
        decisionId,
        kind: "final_answer",
        payload: { artifactId: "artifact_space_orbs_fixed", feedbackId: "feedback_goal_unclear" },
        timestamp: timestamp()
      });

      await controller.waitForCommit(decisionId, { timeout: 5_000 });
      controller.emit({
        type: "decision.committed",
        id: createEventId(),
        runId,
        decisionId,
        timestamp: timestamp()
      });
      controller.emit({
        type: "run.finished",
        id: createEventId(),
        runId,
        status: "passed",
        timestamp: timestamp()
      });
    }
  };
}

function emitValidation(controller, runId, validationId, targetId, result) {
  const evidenceId = `evidence_${validationId}`;
  controller.emit({
    type: "validation.started",
    id: createEventId(),
    runId,
    validationId,
    kind: result.kind,
    targetId,
    targetType: "artifact",
    timestamp: Date.now()
  });
  controller.emit({
    type: "evidence.created",
    id: createEventId(),
    runId,
    evidenceId,
    kind: "validation_result",
    title: result.kind,
    summary: result.summary,
    artifactId: targetId,
    data: result.data,
    timestamp: Date.now()
  });
  controller.emit({
    type: "evidence.attached",
    id: createEventId(),
    runId,
    evidenceId,
    targetId: validationId,
    targetType: "validation",
    timestamp: Date.now()
  });
  controller.emit({
    type: "validation.finished",
    id: createEventId(),
    runId,
    validationId,
    status: result.status,
    summary: result.summary,
    evidenceIds: [evidenceId],
    timestamp: Date.now()
  });
  return { evidenceId };
}

function createSpaceOrbsHtml({ includeGoalText }) {
  return `<!doctype html>
<html>
<head><meta charset="utf-8"><title>Space Orbs</title></head>
<body>
<canvas id="game" width="320" height="200"></canvas>
${includeGoalText ? "<p>Goal: collect glowing orbs. Controls: arrow keys move, Space restarts.</p>" : ""}
<script>
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
ctx.fillStyle = "#101820";
ctx.fillRect(0, 0, canvas.width, canvas.height);
ctx.fillStyle = "#f2aa4c";
ctx.beginPath();
ctx.arc(160, 100, 18, 0, Math.PI * 2);
ctx.fill();
</script>
</body>
</html>`;
}

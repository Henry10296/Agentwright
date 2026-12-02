import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { persistHtml } from "../../artifact/dist/index.js";
import { createEventId } from "../../core/dist/index.js";
import { generateMarkdownReport } from "../../report/dist/index.js";
import {
  validateContainsControlsText,
  validateContainsScript,
  validateHtmlSyntax
} from "../../validation/dist/index.js";
import { test, expect } from "../dist/index.js";

const traceDir = "test-results/agentwright/traces/artifact-validation-html-report";
const reportPath = "test-results/agentwright/reports/html-report.md";
const generatedPath = "test-results/agentwright/generated/html-report.html";
const fixedPath = "test-results/agentwright/generated/html-report.fixed.html";

test("artifact-validation-html-report records evidence-backed validation", async ({ aw }) => {
  const context = await aw.newContext({ traceDir });
  const run = await context.newRun(createHtmlReportAdapter());

  await run.start("Generate an HTML audit report artifact");

  const generator = run.getByToolCall("mock-artifact-generator.generate");
  await expect(generator).toBeRequested();
  await generator.approve();

  await expect(run.getByArtifact(/html-report\.html/)).toExist();
  await expect(run.getByValidation("html.syntax")).toHavePassed();
  await expect(run.getByValidation("html.contains_script")).toHaveEvidenceBundle();
  await expect(run.getByFeedback(/missing evidence summary/)).toBeTriaged();
  await expect(run.getByFeedback(/missing evidence summary/)).toHaveRegression();

  const final = run.getByDecision("final_answer");
  await expect(final).toBeCommitable();
  await final.commit();
  await run.finished();

  const trace = JSON.parse(await readFile(`${traceDir}/${run.id}.json`, "utf8"));
  assert.equal(trace.schemaVersion, "0.0.6");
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
  assert.match(report, /html-report\.fixed\.html/);
  assert.match(report, /missing evidence summary/);
  assert.match(report, /report exposes evidence and controls/);
});

function createHtmlReportAdapter() {
  return {
    name: "mock-artifact-generator",
    async start({ runId, task, controller }) {
      const timestamp = () => Date.now();
      const toolCallId = "tool_generate_html_report";
      const generatedHtml = createHtmlReport({ includeEvidenceText: false });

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
        input: { kind: "html", name: "html-report" },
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
        artifactId: "artifact_html_report_model",
        path: generatedPath,
        name: "html-report.html",
        source: "model",
        content: generatedHtml,
        timestamp: timestamp()
      });
      controller.emit(modelArtifact.event);

      emitValidation(controller, runId, "validation_html_syntax", "artifact_html_report_model", validateHtmlSyntax(generatedHtml));
      emitValidation(controller, runId, "validation_html_script", "artifact_html_report_model", validateContainsScript(generatedHtml));

      const feedbackEvidenceId = "evidence_feedback_evidence_summary";
      controller.emit({
        type: "evidence.created",
        id: createEventId(),
        runId,
        evidenceId: feedbackEvidenceId,
        kind: "manual_note",
        title: "Reviewer feedback",
        summary: "missing evidence summary",
        timestamp: timestamp()
      });
      controller.emit({
        type: "feedback.received",
        id: createEventId(),
        runId,
        feedbackId: "feedback_evidence_summary",
        source: "reviewer",
        targetId: "artifact_html_report_model",
        summary: "missing evidence summary",
        severity: "major",
        evidenceIds: [feedbackEvidenceId],
        timestamp: timestamp()
      });
      controller.emit({
        type: "evidence.attached",
        id: createEventId(),
        runId,
        evidenceId: feedbackEvidenceId,
        targetId: "feedback_evidence_summary",
        targetType: "feedback",
        timestamp: timestamp()
      });
      controller.emit({
        type: "feedback.triaged",
        id: createEventId(),
        runId,
        feedbackId: "feedback_evidence_summary",
        category: "ux",
        decision: "fix_now",
        reason: "The artifact is structurally valid but does not expose the inspected evidence.",
        timestamp: timestamp()
      });

      const fixedHtml = createHtmlReport({ includeEvidenceText: true });
      const fixedArtifact = await persistHtml({
        runId,
        eventId: createEventId(),
        artifactId: "artifact_html_report_fixed",
        path: fixedPath,
        name: "html-report.fixed.html",
        source: "manual_fix",
        content: fixedHtml,
        timestamp: timestamp()
      });
      controller.emit(fixedArtifact.event);

      const regression = emitValidation(controller, runId, "validation_evidence_controls_regression", "artifact_html_report_fixed", validateContainsControlsText(fixedHtml));
      controller.emit({
        type: "feedback.regression_added",
        id: createEventId(),
        runId,
        feedbackId: "feedback_evidence_summary",
        testName: "report exposes evidence and controls",
        file: "packages/test/test/artifact-validation-html.test.mjs",
        validationId: "validation_evidence_controls_regression",
        evidenceIds: [regression.evidenceId],
        timestamp: timestamp()
      });
      controller.emit({
        type: "feedback.closed",
        id: createEventId(),
        runId,
        feedbackId: "feedback_evidence_summary",
        resolution: "Evidence and controls text are visible in the fixed artifact.",
        timestamp: timestamp()
      });

      const decisionId = "decision_final_report";
      controller.emit({
        type: "decision.proposed",
        id: createEventId(),
        runId,
        decisionId,
        kind: "final_answer",
        payload: { artifactId: "artifact_html_report_fixed", feedbackId: "feedback_evidence_summary" },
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

function createHtmlReport({ includeEvidenceText }) {
  return `<!doctype html>
<html>
<head><meta charset="utf-8"><title>Audit Report</title></head>
<body>
<main>
<h1>Audit Report</h1>
${includeEvidenceText ? "<p>Evidence: package.json and docs/PROJECT_MANAGEMENT.md inspected. Controls: approve, block, or request follow-up evidence.</p>" : ""}
</main>
<script>
document.body.dataset.agentwrightArtifact = "audit-report";
</script>
</body>
</html>`;
}

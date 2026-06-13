import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { persistArtifact } from "../packages/artifact/dist/index.js";
import { AgentContext, createEventId } from "../packages/core/dist/index.js";
import { generateMarkdownReport } from "../packages/report/dist/index.js";

const outputDir = "docs/experiments/agentwright-self-audit";
await mkdir(outputDir, { recursive: true });

const files = {
  packageJson: await readFile("package.json", "utf8"),
  validation: await readFile("packages/validation/src/index.ts", "utf8"),
  agentEvent: await readFile("packages/core/src/agent-event.ts", "utf8"),
  expect: await readFile("packages/expect/src/index.ts", "utf8"),
  traceRecorder: await readFile("packages/core/src/trace-recorder.ts", "utf8"),
  report: await readFile("packages/report/src/index.ts", "utf8"),
  mediumScript: await readFile("scripts/run-v002-medium-games.mjs", "utf8"),
  mediumResults: await readFile("docs/experiments/v002-medium-games/results.json", "utf8"),
  gallery: await readFile("docs/experiments/v002-medium-games/gallery.html", "utf8"),
  checkWorkspace: await readFile("scripts/check-workspace.mjs", "utf8")
};

const context = new AgentContext();
const run = await context.newRun(createSelfAuditAdapter(files));
await run.start("Self-audit AgentWright v0.0.2 and the medium-games validation chain.");
await run.finished({ timeout: 2_000 });

const trace = run.trace();
await writeFile(join(outputDir, "trace.json"), `${JSON.stringify(trace, null, 2)}\n`, "utf8");
await writeFile(join(outputDir, "TRACE_REPORT.md"), `${generateMarkdownReport(trace)}\n`, "utf8");
await writeFile(join(outputDir, "REVIEW.md"), renderHumanReview(trace), "utf8");

console.log(`status=${trace.result.status}`);
console.log(`validations=${trace.validations.length}`);
console.log(`failed=${trace.validations.filter((item) => item.status !== "passed").length}`);
console.log(`feedback=${trace.feedback.length}`);
console.log(`wrote=${join(outputDir, "REVIEW.md")}`);

function createSelfAuditAdapter(inputFiles) {
  return {
    name: "agentwright-self-audit",
    async start({ runId, controller }) {
      const findings = evaluateAgentWright(inputFiles);
      const artifactPath = join(outputDir, "AUDIT_INPUT.md");
      const artifact = await persistArtifact({
        runId,
        eventId: createEventId(),
        artifactId: "artifact_agentwright_audit_input",
        path: artifactPath,
        name: "AUDIT_INPUT.md",
        kind: "markdown",
        source: "test_fixture",
        content: renderAuditInput(findings)
      });
      controller.emit(artifact.event);

      for (const finding of findings) {
        emitValidation(controller, runId, finding);
        if (finding.status !== "passed") emitFeedback(controller, runId, finding);
      }

      controller.emit({
        type: "run.finished",
        id: createEventId(),
        runId,
        status: findings.some((item) => item.severity === "blocking" && item.status !== "passed") ? "blocked" : "passed",
        error: findings.filter((item) => item.status !== "passed").map((item) => item.id).join(", "),
        timestamp: Date.now()
      });
    }
  };
}

function evaluateAgentWright(input) {
  const results = JSON.parse(input.mediumResults);
  const packageJson = JSON.parse(input.packageJson);
  const fixedGameplayCount = new Set([...input.gallery.matchAll(/artifacts\/[a-z-]+\.fixed\.html/g)].map((match) => match[0])).size;
  const hasAgentSemanticPolicyGate =
    /intent|policy|plan|goal_understanding|semantic|trajectory quality|action quality/i.test(`${input.validation}\n${input.expect}`);
  const testRunsMediumGames = /run-v002-medium-games/.test(packageJson.scripts?.test ?? "") || /run-v002-medium-games/.test(input.packageJson);
  const validationAllowsArbitraryKinds = /BuiltInValidationKind \| \(string & \{\}\)/.test(input.agentEvent);
  const traceDefinesBlockerIds = /blockerIds\?: string\[\]/.test(input.traceRecorder);
  const tracePopulatesBlockerIds = /blockerIds:/.test(input.traceRecorder);
  const duplicateEvidenceAttached = (input.agentEvent.match(/type: "evidence\.attached"/g) ?? []).length > 1;
  const githubCiMissing =
    input.checkWorkspace.includes(".github/workflows/ci.yml") && !existsSync(".github/workflows/ci.yml");

  return [
    {
      id: "aw.medium_games_have_unique_gameplay_gate",
      kind: "aw.medium_games_have_unique_gameplay_gate",
      status: input.mediumScript.includes("validateUniqueGameplay") && results.summary.totalValidations >= 110 ? "passed" : "failed",
      severity: "major",
      summary: `Current medium-games run has ${results.summary.totalValidations} validations and ${results.summary.totalEvidence} evidence bundles; unique gameplay gate ${
        input.mediumScript.includes("validateUniqueGameplay") ? "exists" : "missing"
      }.`
    },
    {
      id: "aw.agent_behavior_semantics_not_strict",
      kind: "aw.agent_behavior_semantics_not_strict",
      status: hasAgentSemanticPolicyGate ? "passed" : "failed",
      severity: "blocking",
      summary:
        "AgentWright records and gates artifact/evidence/feedback structure, but it does not yet define a first-class policy for judging whether the agent understood intent, chose a reasonable action path, or produced a high-quality trajectory."
    },
    {
      id: "aw.medium_games_not_in_default_test_gate",
      kind: "aw.medium_games_not_in_default_test_gate",
      status: testRunsMediumGames ? "passed" : "failed",
      severity: "major",
      summary:
        "The expensive medium-games experiment is not part of the default test script, so a normal pnpm test can pass while the showcase experiment is stale or broken."
    },
    {
      id: "aw.validation_kind_has_no_registry",
      kind: "aw.validation_kind_has_no_registry",
      status: validationAllowsArbitraryKinds ? "failed" : "passed",
      severity: "major",
      summary:
        "ValidationKind accepts arbitrary strings. This makes experiments easy to extend, but AW has no central registry, owner, severity, or required evidence schema for custom validations."
    },
    {
      id: "aw.trace_blocker_ids_not_populated",
      kind: "aw.trace_blocker_ids_not_populated",
      status: traceDefinesBlockerIds && !tracePopulatesBlockerIds ? "failed" : "passed",
      severity: "major",
      summary:
        "AgentTraceV002 exposes blockerIds, but TraceRecorder.createTrace does not populate them. Reports infer blockers textually instead of carrying structured blocker IDs."
    },
    {
      id: "aw.legacy_evidence_attached_shape_is_ambiguous",
      kind: "aw.legacy_evidence_attached_shape_is_ambiguous",
      status: duplicateEvidenceAttached ? "failed" : "passed",
      severity: "major",
      summary:
        "AgentEvent has two evidence.attached variants: legacy claim attachment and v0.0.2 target attachment. The runtime handles both, but the event contract is ambiguous."
    },
    {
      id: "aw.workspace_check_requires_missing_github_ci",
      kind: "aw.workspace_check_requires_missing_github_ci",
      status: githubCiMissing ? "failed" : "passed",
      severity: "major",
      summary: githubCiMissing
        ? "scripts/check-workspace.mjs requires .github/workflows/ci.yml, but this checkout currently lacks that file. The check script is not aligned with the actual workspace state."
        : "scripts/check-workspace.mjs requires .github/workflows/ci.yml and the file exists in this checkout."
    },
    {
      id: "aw.gallery_preview_exposes_visual_difference",
      kind: "aw.gallery_preview_exposes_visual_difference",
      status: fixedGameplayCount === 10 && input.gallery.includes("height: 520px") ? "passed" : "failed",
      severity: "minor",
      summary: `Gallery links ${fixedGameplayCount} fixed artifacts and uses the taller preview frame so visual differences are visible without opening each game.`
    }
  ];
}

function emitValidation(controller, runId, finding) {
  const evidenceId = `evidence_${finding.id}`;
  controller.emit({
    type: "validation.started",
    id: createEventId(),
    runId,
    validationId: finding.id,
    kind: finding.kind,
    targetId: "artifact_agentwright_audit_input",
    targetType: "artifact",
    timestamp: Date.now()
  });
  controller.emit({
    type: "evidence.created",
    id: createEventId(),
    runId,
    evidenceId,
    kind: "validation_result",
    title: finding.id,
    summary: finding.summary,
    artifactId: "artifact_agentwright_audit_input",
    data: { severity: finding.severity },
    timestamp: Date.now()
  });
  controller.emit({
    type: "evidence.attached",
    id: createEventId(),
    runId,
    evidenceId,
    targetId: finding.id,
    targetType: "validation",
    timestamp: Date.now()
  });
  controller.emit({
    type: "validation.finished",
    id: createEventId(),
    runId,
    validationId: finding.id,
    status: finding.status,
    summary: finding.summary,
    evidenceIds: [evidenceId],
    timestamp: Date.now()
  });
}

function emitFeedback(controller, runId, finding) {
  const feedbackId = `feedback_${finding.id}`;
  const evidenceId = `evidence_${finding.id}`;
  controller.emit({
    type: "feedback.received",
    id: createEventId(),
    runId,
    feedbackId,
    source: "automated_check",
    targetId: "artifact_agentwright_audit_input",
    summary: finding.summary,
    severity: finding.severity,
    evidenceIds: [evidenceId],
    timestamp: Date.now()
  });
  controller.emit({
    type: "feedback.triaged",
    id: createEventId(),
    runId,
    feedbackId,
    category: finding.id.includes("semantics") ? "validation" : "scope",
    decision: "fix_now",
    reason: "Self-audit finding blocks reliable release claims until explicitly addressed.",
    timestamp: Date.now()
  });
}

function renderAuditInput(findings) {
  return [
    "# AgentWright Self-Audit Input",
    "",
    ...findings.map((item) => `- ${item.id}: ${item.status}; ${item.summary}`),
    ""
  ].join("\n");
}

function renderHumanReview(trace) {
  const failed = trace.validations.filter((item) => item.status !== "passed");
  return [
    "# AgentWright Self-Audit Review",
    "",
    "## Result",
    "",
    `- Status: ${trace.result.status}`,
    `- Validations: ${trace.validations.length}`,
    `- Failed validations: ${failed.length}`,
    `- Feedback records: ${trace.feedback.length}`,
    "",
    "## Failed Findings",
    "",
    ...failed.map((item) => `- ${item.validationId}: ${item.summary}`),
    "",
    "## Passed Findings",
    "",
    ...trace.validations.filter((item) => item.status === "passed").map((item) => `- ${item.validationId}: ${item.summary}`),
    ""
  ].join("\n");
}

import type { AgentTrace, AgentTraceV002 } from "@agentwright/core";

export function generateMarkdownReport(trace: AgentTrace): string {
  if (trace.schemaVersion === "0.0.1") return generateLegacyReport(trace);
  return generateV002Report(trace);
}

function generateLegacyReport(trace: Extract<AgentTrace, { schemaVersion: "0.0.1" }>): string {
  return [
    "# AgentWright Trace Report",
    "",
    "## Run Summary",
    "",
    `- Run: ${trace.runId}`,
    `- Schema: ${trace.schemaVersion} (legacy)`,
    `- Status: ${trace.result.status}`,
    trace.result.error ? `- Error: ${trace.result.error}` : undefined,
    "",
    "## Compatibility Note",
    "",
    "This is a v0.0.1 trace. Artifact, validation, evidence bundle, feedback, and regression sections are not available as first-class trace records.",
    "",
    "## Event Summary",
    "",
    `- Events: ${trace.events.length}`,
    `- Snapshots: ${trace.snapshots.length}`,
    `- Expectations: ${trace.expectations.length}`,
    `- Actions: ${trace.actions.length}`,
    ""
  ]
    .filter((line): line is string => line !== undefined)
    .join("\n");
}

function generateV002Report(trace: AgentTraceV002): string {
  return [
    "# AgentWright Trace Report",
    "",
    "## Run Summary",
    "",
    `- Run: ${trace.runId}`,
    `- Schema: ${trace.schemaVersion}`,
    `- Agent: ${trace.agent.name}`,
    `- Adapter: ${trace.agent.adapter}`,
    `- Status: ${trace.result.status}`,
    `- Summary: ${trace.result.summary}`,
    trace.result.error ? `- Error: ${trace.result.error}` : undefined,
    "",
    "## Artifacts",
    "",
    ...listOrNone(trace.artifacts.map((artifact) => `- ${artifact.name} (${artifact.kind}, ${artifact.source}) at ${artifact.path}; sha256=${artifact.sha256}; size=${artifact.sizeBytes}`)),
    "",
    "## Validation Results",
    "",
    ...listOrNone(
      trace.validations.map((validation) => {
        const evidence = validation.evidenceIds.length > 0 ? validation.evidenceIds.join(", ") : "missing evidence";
        return `- ${validation.kind} on ${validation.targetType}:${validation.targetId} -> ${validation.status}; evidence=${evidence}; ${validation.summary ?? ""}`.trim();
      })
    ),
    "",
    "## Evidence Bundles",
    "",
    ...listOrNone(
      trace.evidence.map((evidence) => {
        const path = evidence.path ? `; path=${evidence.path}` : "";
        const targets = evidence.targets.length > 0 ? `; targets=${evidence.targets.map((target) => `${target.targetType}:${target.targetId}`).join(", ")}` : "";
        return `- ${evidence.title} (${evidence.kind})${path}${targets}: ${evidence.summary}`;
      })
    ),
    "",
    "## Feedback Lifecycle",
    "",
    ...listOrNone(
      trace.feedback.map((feedback) => {
        const regression = feedback.regression
          ? `; regression=${feedback.regression.testName} (${feedback.regression.status})`
          : "";
        const resolution = feedback.resolution ? `; resolution=${feedback.resolution}` : "";
        return `- ${feedback.summary} [${feedback.severity}] status=${feedback.status}; decision=${feedback.decision ?? "none"}${regression}${resolution}`;
      })
    ),
    "",
    "## Regression Tests",
    "",
    ...listOrNone(
      trace.feedback
        .filter((feedback) => feedback.regression)
        .map((feedback) => {
          const regression = feedback.regression!;
          return `- ${regression.testName} in ${regression.file}: ${regression.status}; validation=${regression.validationId}; evidence=${regression.evidenceIds.join(", ")}`;
        })
    ),
    "",
    "## Final Decision",
    "",
    ...listOrNone(
      trace.snapshots.at(-1)?.decisions.map((decision) => `- ${decision.name}:${decision.id} -> ${decision.status}`) ?? []
    ),
    "",
    "## Open Blockers",
    "",
    ...listOrNone(openBlockers(trace)),
    ""
  ]
    .filter((line): line is string => line !== undefined)
    .join("\n");
}

function openBlockers(trace: AgentTraceV002): string[] {
  const blockers: string[] = [];
  for (const validation of trace.validations) {
    if (validation.status !== "passed") blockers.push(`- validation ${validation.validationId} is ${validation.status}`);
    if (validation.evidenceIds.length === 0) blockers.push(`- validation ${validation.validationId} has no evidence`);
  }
  for (const feedback of trace.feedback) {
    if (feedback.severity === "blocking" && feedback.status !== "closed") blockers.push(`- blocking feedback ${feedback.feedbackId} is ${feedback.status}`);
    if (feedback.decision === "fix_now" && !feedback.regression) blockers.push(`- feedback ${feedback.feedbackId} has no regression`);
    if (feedback.regression && feedback.regression.status !== "passed") blockers.push(`- feedback ${feedback.feedbackId} regression is ${feedback.regression.status}`);
  }
  return blockers;
}

function listOrNone(items: string[]): string[] {
  return items.length > 0 ? items : ["- None"];
}

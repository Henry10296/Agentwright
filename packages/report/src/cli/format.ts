import { join } from "node:path";
import type { TestRunResult, TraceInspection } from "./types.js";

export function formatLineRun(run: TestRunResult, outputDir: string, reportOutput?: string): string {
  const lines = [
    run.status === "passed" ? "AgentWright meta-test: PASS" : "AgentWright meta-test: FAIL",
    `Traces: ${run.total}, passed: ${run.passed}, failed: ${run.failed}`,
    `Results: ${join(outputDir, "results.json")}`,
    reportOutput ? `Report: ${reportOutput}` : undefined,
    ""
  ].filter((line): line is string => line !== undefined);

  for (const result of run.results) {
    lines.push(`${result.status === "passed" ? "ok" : "not ok"} ${result.file}`);
    if (result.status === "failed") {
      lines.push(...result.inspection.blockers.map((blocker) => `  blocker: ${blocker}`));
      lines.push(...result.inspection.reflections.map((reflection) => `  fix: ${reflection.suggestedFix}`));
    }
  }
  return lines.join("\n");
}

export function formatInspection(inspection: TraceInspection): string {
  return [
    `Run: ${inspection.runId}`,
    `Schema: ${inspection.schemaVersion}`,
    `Status: ${inspection.status}`,
    "",
    "Contracts:",
    ...listOrNone(inspection.contracts.map((contract) => `- ${contract.id}: ${contract.status}`)),
    "",
    "Gates:",
    ...listOrNone(inspection.gates.map((gate) => `- ${gate.id} before=${gate.before}: ${gate.status}; violations=${gate.violations.join(", ") || "none"}`)),
    "",
    "Blockers:",
    ...listOrNone(inspection.blockers.map((blocker) => `- ${blocker}`)),
    "",
    "Reflection Hints:",
    ...listOrNone(inspection.reflections.map((reflection) => `- ${reflection.id}: ${reflection.suggestedFix}`))
  ].join("\n");
}

function listOrNone(items: string[]): string[] {
  return items.length > 0 ? items : ["- None"];
}

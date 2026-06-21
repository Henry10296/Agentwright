#!/usr/bin/env node
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { generateMarkdownReport } from "./index.js";
import type { AgentTrace } from "@agentwright/core";

const args = process.argv.slice(2).filter((arg) => arg !== "--");
const command = args[0] === "report" || args[0] === "inspect" || args[0] === "test" ? args[0] : "report";
const commandArgs = command === args[0] ? args.slice(1) : args;
const input = commandArgs[0];
const outIndex = commandArgs.indexOf("--out");
const output = outIndex >= 0 ? commandArgs[outIndex + 1] : undefined;
const reportIndex = commandArgs.indexOf("--report");
const reportOutput = reportIndex >= 0 ? commandArgs[reportIndex + 1] : undefined;
const json = commandArgs.includes("--json");

if (!input || (command === "report" && !output) || (command === "test" && reportIndex >= 0 && !reportOutput)) {
  console.error(
    [
      "Usage:",
      "  agentwright test <trace.json> [--json] [--report <report.md>]",
      "  agentwright report <trace.json> --out <report.md>",
      "  agentwright inspect <trace.json> [--json]",
      "  agentwright-report <trace.json> --out <report.md>"
    ].join("\n")
  );
  process.exitCode = 1;
} else {
  const trace = JSON.parse(await readFile(input, "utf8")) as AgentTrace;
  if (command === "report") {
    const report = generateMarkdownReport(trace);
    await mkdir(dirname(output!), { recursive: true });
    await writeFile(output!, `${report}\n`, "utf8");
    console.log(`Wrote ${output}`);
  } else if (command === "inspect") {
    const inspection = inspectTrace(trace);
    if (json) {
      console.log(JSON.stringify(inspection, null, 2));
    } else {
      console.log(formatInspection(inspection));
    }
    process.exitCode = inspection.blockers.length > 0 ? 2 : 0;
  } else {
    const inspection = inspectTrace(trace);
    if (reportOutput) {
      const report = generateMarkdownReport(trace);
      await mkdir(dirname(reportOutput), { recursive: true });
      await writeFile(reportOutput, `${report}\n`, "utf8");
    }
    if (json) {
      console.log(JSON.stringify(inspection, null, 2));
    } else {
      console.log(formatTestResult(inspection, reportOutput));
    }
    process.exitCode = inspection.blockers.length > 0 ? 2 : 0;
  }
}

type TraceInspection = {
  runId: string;
  schemaVersion: AgentTrace["schemaVersion"];
  status: string;
  contracts: Array<{ id: string; status: string }>;
  gates: Array<{ id: string; before: string; status: string; violations: string[] }>;
  reflections: Array<{ id: string; severity: string; reason: string; suggestedFix: string; targetEventIds: string[] }>;
  blockers: string[];
};

function inspectTrace(trace: AgentTrace): TraceInspection {
  const status = "summary" in trace.result ? `${trace.result.status}: ${trace.result.summary}` : trace.result.status;
  const inspection: TraceInspection = {
    runId: trace.runId,
    schemaVersion: trace.schemaVersion,
    status,
    contracts: [],
    gates: [],
    reflections: [],
    blockers: []
  };

  if (!("contracts" in trace)) return inspection;

  inspection.contracts = trace.contracts.map((contract) => ({ id: contract.contractId, status: contract.status }));
  inspection.gates = trace.contractGates.map((gate) => ({
    id: gate.gateId,
    before: gate.before,
    status: gate.status,
    violations: [...gate.violationIds]
  }));
  inspection.reflections = trace.contractViolations.map((violation) => ({
    id: violation.violationId,
    severity: violation.severity,
    reason: violation.reason,
    suggestedFix: violation.suggestedFix,
    targetEventIds: [...violation.targetEventIds]
  }));

  for (const contract of trace.contracts) {
    if (contract.status === "violated") inspection.blockers.push(`contract ${contract.contractId} is violated`);
  }
  for (const checkpoint of trace.contractCheckpoints) {
    if (checkpoint.status !== "satisfied") inspection.blockers.push(`checkpoint ${checkpoint.checkpointId} is ${checkpoint.status}`);
  }
  for (const gate of trace.contractGates) {
    if (gate.status === "failed" || gate.status === "blocked") inspection.blockers.push(`gate ${gate.gateId} is ${gate.status}`);
    if (gate.before === "commit" && gate.status !== "passed") inspection.blockers.push(`commit gate ${gate.gateId} is ${gate.status}`);
  }
  for (const violation of trace.contractViolations) {
    if (violation.severity === "major" || violation.severity === "blocking") {
      inspection.blockers.push(`violation ${violation.violationId} ${violation.severity}: ${violation.reason}`);
    }
  }

  return inspection;
}

function formatInspection(inspection: TraceInspection): string {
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
    ...listOrNone(inspection.blockers.map((blocker) => `- ${blocker}`))
  ].join("\n");
}

function formatTestResult(inspection: TraceInspection, reportOutput?: string): string {
  const passed = inspection.blockers.length === 0;
  return [
    passed ? "AgentWright meta-test: PASS" : "AgentWright meta-test: FAIL",
    `Run: ${inspection.runId}`,
    `Schema: ${inspection.schemaVersion}`,
    `Status: ${inspection.status}`,
    reportOutput ? `Report: ${reportOutput}` : undefined,
    "",
    "Blockers:",
    ...listOrNone(inspection.blockers.map((blocker) => `- ${blocker}`)),
    "",
    "Reflection Hints:",
    ...listOrNone(
      inspection.reflections.map((reflection) => {
        const targets = reflection.targetEventIds.length > 0 ? ` targetEvents=${reflection.targetEventIds.join(",")}` : "";
        return `- ${reflection.id} [${reflection.severity}] ${reflection.reason}; fix=${reflection.suggestedFix}${targets}`;
      })
    )
  ]
    .filter((line): line is string => line !== undefined)
    .join("\n");
}

function listOrNone(items: string[]): string[] {
  return items.length > 0 ? items : ["- None"];
}

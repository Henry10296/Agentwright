#!/usr/bin/env node
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { generateMarkdownReport } from "./index.js";
import type { AgentTrace } from "@agentwright/core";

const args = process.argv.slice(2).filter((arg, index) => !(index === 0 && arg === "--"));
const command = args[0] === "report" || args[0] === "inspect" ? args[0] : "report";
const commandArgs = command === args[0] ? args.slice(1) : args;
const input = commandArgs[0];
const outIndex = commandArgs.indexOf("--out");
const output = outIndex >= 0 ? commandArgs[outIndex + 1] : undefined;
const json = commandArgs.includes("--json");

if (!input || (command === "report" && !output)) {
  console.error(
    [
      "Usage:",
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
  } else {
    const inspection = inspectTrace(trace);
    if (json) {
      console.log(JSON.stringify(inspection, null, 2));
    } else {
      console.log(formatInspection(inspection));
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

function listOrNone(items: string[]): string[] {
  return items.length > 0 ? items : ["- None"];
}

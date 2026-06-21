#!/usr/bin/env node
import { mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { basename, dirname, join, relative } from "node:path";
import { generateMarkdownReport } from "./index.js";
import type { AgentTrace } from "@agentwright/core";

type Reporter = "line" | "json";

type AgentWrightConfig = {
  testDir?: string;
  testMatch?: string[];
  reporter?: Reporter;
  outputDir?: string;
  report?: string;
};

type TraceInspection = {
  runId: string;
  schemaVersion: AgentTrace["schemaVersion"];
  status: string;
  contracts: Array<{ id: string; status: string }>;
  gates: Array<{ id: string; before: string; status: string; violations: string[] }>;
  reflections: Array<{ id: string; severity: string; reason: string; suggestedFix: string; targetEventIds: string[] }>;
  blockers: string[];
};

type TestCaseResult = {
  file: string;
  status: "passed" | "failed";
  inspection: TraceInspection;
};

type TestRunResult = {
  status: "passed" | "failed";
  total: number;
  passed: number;
  failed: number;
  results: TestCaseResult[];
};

const defaultConfig: Required<AgentWrightConfig> = {
  testDir: "docs/experiments",
  testMatch: ["trace.json", "*-trace.json", "*.awtrace.json"],
  reporter: "line",
  outputDir: "test-results/agentwright",
  report: ""
};

const rawArgs = process.argv.slice(2).filter((arg) => arg !== "--");
const knownCommands = new Set(["test", "inspect", "report", "init", "show-report", "help"]);
const invokedAsReport = basename(process.argv[1] ?? "").includes("agentwright-report");
const command = resolveCommand(rawArgs, invokedAsReport);
const commandArgs = command === rawArgs[0] ? rawArgs.slice(1) : rawArgs;

try {
  switch (command) {
    case "test":
      await runTestCommand(commandArgs);
      break;
    case "inspect":
      await runInspectCommand(commandArgs);
      break;
    case "report":
      await runReportCommand(commandArgs);
      break;
    case "init":
      await runInitCommand(commandArgs);
      break;
    case "show-report":
      await runShowReportCommand(commandArgs);
      break;
    case "help":
      printUsage();
      break;
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}

function resolveCommand(args: string[], reportBin: boolean): string {
  if (args.length === 0) return reportBin ? "report" : "test";
  if (knownCommands.has(args[0]!)) return args[0]!;
  if (reportBin) return "report";
  return "test";
}

async function runTestCommand(args: string[]): Promise<void> {
  const config = await loadConfig(flagValue(args, "--config"));
  const reporter = reporterFromArgs(args, config);
  const json = hasFlag(args, "--json") || reporter === "json";
  const outputDir = flagValue(args, "--output") ?? config.outputDir ?? defaultConfig.outputDir;
  const reportOutput = flagValue(args, "--report") ?? config.report;
  const inputs = positionalArgs(args);
  const targets = inputs.length > 0 ? inputs : [config.testDir ?? defaultConfig.testDir];
  const files = await discoverTraceFiles(targets, config);

  if (files.length === 0) {
    throw new Error(`No AgentWright trace files found. Searched: ${targets.join(", ")}`);
  }

  const results: TestCaseResult[] = [];
  for (const file of files) {
    const trace = await readTrace(file);
    const inspection = inspectTrace(trace);
    results.push({ file, status: inspection.blockers.length > 0 ? "failed" : "passed", inspection });
  }

  const run = summarizeRun(results);
  await writeOutputArtifacts(outputDir, run, reportOutput, files);

  if (json) {
    console.log(JSON.stringify(run, null, 2));
  } else {
    console.log(formatLineRun(run, outputDir, reportOutput));
  }

  process.exitCode = run.failed > 0 ? 2 : 0;
}

async function runInspectCommand(args: string[]): Promise<void> {
  const input = positionalArgs(args)[0];
  if (!input) throw new Error("Usage: agentwright inspect <trace.json> [--json]");

  const trace = await readTrace(input);
  const inspection = inspectTrace(trace);
  if (hasFlag(args, "--json")) {
    console.log(JSON.stringify(inspection, null, 2));
  } else {
    console.log(formatInspection(inspection));
  }
  process.exitCode = inspection.blockers.length > 0 ? 2 : 0;
}

async function runReportCommand(args: string[]): Promise<void> {
  const input = positionalArgs(args)[0];
  const output = flagValue(args, "--out");
  if (!input || !output) throw new Error("Usage: agentwright report <trace.json> --out <report.md>");

  const trace = await readTrace(input);
  const report = generateMarkdownReport(trace);
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, `${report}\n`, "utf8");
  console.log(`Wrote ${output}`);
}

async function runInitCommand(args: string[]): Promise<void> {
  const output = flagValue(args, "--config") ?? "agentwright.config.json";
  const config: AgentWrightConfig = {
    testDir: "docs/experiments",
    testMatch: ["trace.json", "*-trace.json", "*.awtrace.json"],
    reporter: "line",
    outputDir: "test-results/agentwright"
  };
  await writeFile(output, `${JSON.stringify(config, null, 2)}\n`, "utf8");
  console.log(`Wrote ${output}`);
}

async function runShowReportCommand(args: string[]): Promise<void> {
  const input = positionalArgs(args)[0] ?? "test-results/agentwright/results.json";
  const content = await readFile(input, "utf8");
  console.log(content);
}

async function loadConfig(configPath?: string): Promise<AgentWrightConfig> {
  const path = configPath ?? "agentwright.config.json";
  try {
    const content = await readFile(path, "utf8");
    return { ...defaultConfig, ...(JSON.parse(content) as AgentWrightConfig) };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return { ...defaultConfig };
    throw error;
  }
}

async function discoverTraceFiles(inputs: string[], config: AgentWrightConfig): Promise<string[]> {
  const matches = config.testMatch ?? defaultConfig.testMatch;
  const files = new Set<string>();

  for (const input of inputs) {
    const info = await stat(input);
    if (info.isFile()) {
      files.add(input);
      continue;
    }
    if (!info.isDirectory()) continue;

    for (const file of await walk(input)) {
      const rel = relative(input, file).replaceAll("\\", "/");
      if (matchesTrace(file, rel, matches)) files.add(file);
    }
  }

  return [...files].sort();
}

async function walk(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    if (entry.name === "node_modules" || entry.name === ".git") continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await walk(path)));
    } else if (entry.isFile()) {
      files.push(path);
    }
  }
  return files;
}

function matchesTrace(file: string, rel: string, patterns: string[]): boolean {
  const name = basename(file);
  return patterns.some((pattern) => {
    if (pattern.startsWith("*")) return name.endsWith(pattern.slice(1));
    if (pattern.includes("/")) return rel === pattern || rel.endsWith(`/${pattern}`);
    return name === pattern;
  });
}

async function readTrace(path: string): Promise<AgentTrace> {
  return JSON.parse(await readFile(path, "utf8")) as AgentTrace;
}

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

function summarizeRun(results: TestCaseResult[]): TestRunResult {
  const failed = results.filter((result) => result.status === "failed").length;
  return {
    status: failed > 0 ? "failed" : "passed",
    total: results.length,
    passed: results.length - failed,
    failed,
    results
  };
}

async function writeOutputArtifacts(outputDir: string, run: TestRunResult, reportOutput: string | undefined, files: string[]): Promise<void> {
  await mkdir(outputDir, { recursive: true });
  await writeFile(join(outputDir, "results.json"), `${JSON.stringify(run, null, 2)}\n`, "utf8");

  if (reportOutput) {
    const reports: string[] = [];
    for (const file of files) {
      const trace = await readTrace(file);
      reports.push(generateMarkdownReport(trace));
    }
    await mkdir(dirname(reportOutput), { recursive: true });
    await writeFile(reportOutput, `${reports.join("\n\n---\n\n")}\n`, "utf8");
  }
}

function formatLineRun(run: TestRunResult, outputDir: string, reportOutput?: string): string {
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
    ...listOrNone(inspection.blockers.map((blocker) => `- ${blocker}`)),
    "",
    "Reflection Hints:",
    ...listOrNone(inspection.reflections.map((reflection) => `- ${reflection.id}: ${reflection.suggestedFix}`))
  ].join("\n");
}

function reporterFromArgs(args: string[], config: AgentWrightConfig): Reporter {
  const value = flagValue(args, "--reporter") ?? config.reporter ?? defaultConfig.reporter;
  if (value !== "line" && value !== "json") throw new Error(`Unknown reporter: ${value}`);
  return value;
}

function positionalArgs(args: string[]): string[] {
  const result: string[] = [];
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]!;
    if (arg.startsWith("--")) {
      if (flagTakesValue(arg)) index += 1;
      continue;
    }
    result.push(arg);
  }
  return result;
}

function flagValue(args: string[], flag: string): string | undefined {
  const index = args.indexOf(flag);
  if (index === -1) return undefined;
  return args[index + 1];
}

function hasFlag(args: string[], flag: string): boolean {
  return args.includes(flag);
}

function flagTakesValue(flag: string): boolean {
  return ["--config", "--out", "--output", "--report", "--reporter"].includes(flag);
}

function listOrNone(items: string[]): string[] {
  return items.length > 0 ? items : ["- None"];
}

function printUsage(): void {
  console.log(
    [
      "Usage:",
      "  agentwright test [trace-or-dir...] [--config agentwright.config.json] [--reporter line|json] [--output test-results/agentwright] [--report report.md]",
      "  agentwright inspect <trace.json> [--json]",
      "  agentwright report <trace.json> --out <report.md>",
      "  agentwright init [--config agentwright.config.json]",
      "  agentwright show-report [test-results/agentwright/results.json]",
      "",
      "Exit codes:",
      "  0 meta-test passed",
      "  2 meta-test failed with blockers",
      "  1 usage or trace loading failed"
    ].join("\n")
  );
}

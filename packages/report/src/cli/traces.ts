import { readFile, readdir, stat } from "node:fs/promises";
import { basename, join, relative } from "node:path";
import type { AgentTrace } from "@agentwright/core";
import type { JudgedWith } from "@agentwright/adapters";
import type { AgentWrightConfig, TestCaseResult, TestRunResult, TraceInspection } from "./types.js";
import { defaultConfig } from "./config.js";

export async function discoverTraceFiles(inputs: string[], config: AgentWrightConfig): Promise<string[]> {
  const matches = config.testMatch ?? defaultConfig.testMatch;
  const files = new Set<string>();

  for (const input of inputs) {
    let info;
    try {
      info = await stat(input);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        throw new Error(
          `Trace path not found: ${input}\n` +
          "No traces yet? Import a real agent session first (Claude Code: ~/.claude/projects/<project>/<session>.jsonl):\n" +
          "  aw import <session.jsonl>\n" +
          "Or set up a project: aw init"
        );
      }
      throw error;
    }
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

export async function readTrace(path: string): Promise<AgentTrace> {
  let content: string;
  try {
    content = await readFile(path, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      throw new Error(
        `Trace file not found: ${path}\n` +
        "Convert a raw agent session into a trace first:\n" +
        "  aw import <session.jsonl>"
      );
    }
    throw error;
  }
  try {
    return JSON.parse(content) as AgentTrace;
  } catch (error) {
    if (error instanceof SyntaxError) {
      const looksLikeJsonl = content.trimStart().startsWith("{") && content.includes("\n{");
      const hint = looksLikeJsonl
        ? "This looks like a raw session JSONL (one JSON per line). Convert it first:\n  aw import <session.jsonl>"
        : "Expected an AgentWright trace JSON. Convert a raw agent session first:\n  aw import <session.jsonl>";
      throw new Error(`${path} is not valid trace JSON (${error.message}).\n${hint}`);
    }
    throw error;
  }
}

export function inspectTrace(trace: AgentTrace): TraceInspection {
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

export function summarizeRun(results: TestCaseResult[], judgedWith: JudgedWith): TestRunResult {
  const failed = results.filter((result) => result.status === "failed").length;
  return {
    status: failed > 0 ? "failed" : "passed",
    total: results.length,
    passed: results.length - failed,
    failed,
    results,
    judgedWith
  };
}

function matchesTrace(file: string, rel: string, patterns: string[]): boolean {
  const name = basename(file);
  return patterns.some((pattern) => {
    if (pattern.startsWith("*")) return name.endsWith(pattern.slice(1));
    if (pattern.includes("/")) return rel === pattern || rel.endsWith(`/${pattern}`);
    return name === pattern;
  });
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

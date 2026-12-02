import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { formatFineCheck, runFineCheck } from "@agentwright/report/dist/cli/checks.js";
import { defaultConfig, loadConfig } from "@agentwright/report/dist/cli/config.js";
import { discoverTraceFiles, inspectTrace as inspectLoadedTrace, readTrace, summarizeRun } from "@agentwright/report/dist/cli/traces.js";
import { buildJudgedWith, generateMarkdownReport as generateInternalMarkdownReport, type JudgedWith } from "@agentwright/report";

// P5 provenance re-exports: SDK consumers assert the registry pin against the same
// surface they consume verdicts from.
export {
  assertRegistryPinned,
  buildJudgedWith,
  compilePredicateTableHash,
  PINNED_HASH,
  REGISTRY_VERSION,
  TRACE_SCHEMA_VERSION
} from "@agentwright/report";
export type { JudgedWith } from "@agentwright/report";

export type AgentWrightFineCheckName = "intent" | "evidence" | "trajectory" | "reflection" | "correction" | "commit";

export type AgentWrightTrace = Record<string, unknown>;

export type AgentWrightRunOptions = {
  configPath?: string;
  testMatch?: string[];
  reporter?: "line" | "json";
  outputDir?: string;
};

export type AgentWrightTraceInspection = {
  runId: string;
  schemaVersion: string;
  status: string;
  contracts: Array<{ id: string; status: string }>;
  gates: Array<{ id: string; before: string; status: string; violations: string[] }>;
  reflections: Array<{ id: string; severity: string; reason: string; suggestedFix: string; targetEventIds: string[] }>;
  blockers: string[];
};

export type AgentWrightTestCaseResult = {
  file: string;
  status: "passed" | "failed";
  inspection: AgentWrightTraceInspection;
};

export type AgentWrightTestRunResult = {
  status: "passed" | "failed";
  total: number;
  passed: number;
  failed: number;
  results: AgentWrightTestCaseResult[];
  /** P5 provenance stamp: which schema/contract/registry version produced these verdicts. */
  judgedWith: JudgedWith;
};

export type AgentWrightFineCheckResult = {
  name: AgentWrightFineCheckName;
  status: "passed" | "failed";
  blockers: string[];
  hints: string[];
  text: string;
};

export async function runTraceTests(paths: string[], options: AgentWrightRunOptions = {}): Promise<AgentWrightTestRunResult> {
  const config = options.configPath ? await loadConfig(options.configPath) : { ...defaultConfig };
  const mergedConfig = {
    ...config,
    testMatch: options.testMatch ?? config.testMatch,
    reporter: options.reporter ?? config.reporter,
    outputDir: options.outputDir ?? config.outputDir
  };
  const targets = paths.length > 0 ? paths : [mergedConfig.testDir ?? defaultConfig.testDir ?? "."];
  const files = await discoverTraceFiles(targets, mergedConfig);

  if (files.length === 0) {
    throw new Error(`No AgentWright trace files found. Searched: ${targets.join(", ")}`);
  }

  const results = [];
  const contractVersions = new Set<string>();
  for (const file of files) {
    const trace = await readTrace(file);
    const inspection = inspectLoadedTrace(trace);
    if ("contracts" in trace) {
      for (const contract of trace.contracts) contractVersions.add(contract.version);
    }
    results.push({ file, status: inspection.blockers.length > 0 ? "failed" : "passed", inspection } as const);
  }
  const contractVersion = contractVersions.size === 0 ? null : [...contractVersions].sort().join(",");

  return summarizeRun(results, buildJudgedWith(contractVersion)) as AgentWrightTestRunResult;
}

export async function inspectTraceFile(tracePath: string): Promise<AgentWrightTraceInspection> {
  return inspectLoadedTrace(await readTrace(tracePath)) as AgentWrightTraceInspection;
}

export async function runFineCheckForTrace(tracePath: string, name: AgentWrightFineCheckName): Promise<AgentWrightFineCheckResult> {
  const result = runFineCheck(await readTrace(tracePath), name);
  return {
    ...result,
    name,
    text: formatFineCheck(result)
  };
}

export function generateMarkdownReport(trace: AgentWrightTrace): string {
  return generateInternalMarkdownReport(trace as Parameters<typeof generateInternalMarkdownReport>[0]);
}

export async function generateReportForTrace(tracePath: string, outPath?: string): Promise<{ markdown: string; outPath?: string }> {
  const markdown = generateMarkdownReport((await readTrace(tracePath)) as AgentWrightTrace);
  if (outPath) {
    await mkdir(dirname(outPath), { recursive: true });
    await writeFile(outPath, `${markdown}\n`, "utf8");
  }
  return outPath ? { markdown, outPath } : { markdown };
}

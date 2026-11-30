import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { TraceRecorder, projectAgentDOM, type AgentEvent, type AgentTrace } from "@agentwright/core";
import { contractEventFromConfig, extractAnnotations, parseContractConfig, wireCheckpointsFromConfig, type ContractConfig } from "@agentwright/adapters";
import { generateMarkdownReport } from "../index.js";
import { flagValue, hasFlag, positionalArgs } from "../cli/args.js";
import { defaultConfig, loadConfig } from "../cli/config.js";
import { formatLineRun } from "../cli/format.js";
import { discoverTraceFiles, inspectTrace, readTrace, summarizeRun } from "../cli/traces.js";
import type { AgentWrightConfig, CliCommand, Reporter, TestRunResult } from "../cli/types.js";

export const testCommand: CliCommand = {
  name: "test",
  summary: "Run trace meta-tests",
  help: [
    "Usage:",
    "  agentwright test [trace-or-dir...] [--config agentwright.config.json] [--contract <contract.json>] [--reporter line|json] [--output test-results/agentwright] [--report report.md] [--json]",
    "",
    "Runs AgentWright meta-tests against trace files or directories.",
    "--contract replaces each trace's declared contract with the given contract",
    "config (JSON), re-wires checkpoint evidence deterministically, and re-evaluates.",
  ],
  async run(args: string[]): Promise<void> {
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

    const contractPath = flagValue(args, "--contract") ?? (config.contractPath || undefined);
    const contractConfig = contractPath ? await loadContractConfig(contractPath) : undefined;

    const results: { file: string; status: "passed" | "failed"; inspection: ReturnType<typeof inspectTrace> }[] = [];
    const tracesForReport = new Map<string, AgentTrace>();
    for (const file of files) {
      const loaded = await readTrace(file);
      const trace = contractConfig ? rebuildTraceWithContract(loaded, contractConfig) : loaded;
      tracesForReport.set(file, trace);
      const inspection = inspectTrace(trace);
      results.push({ file, status: inspection.blockers.length > 0 ? "failed" : "passed", inspection });
    }

    const run = summarizeRun(results);
    await writeOutputArtifacts(outputDir, run, reportOutput, tracesForReport);

    if (json) {
      console.log(JSON.stringify(run, null, 2));
    } else {
      console.log(formatLineRun(run, outputDir, reportOutput));
    }

    process.exitCode = run.failed > 0 ? 2 : 0;
  }
};

async function loadContractConfig(path: string): Promise<ContractConfig> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    throw new Error(`Cannot read contract config ${path}: ${error instanceof Error ? error.message : String(error)}`);
  }
  return parseContractConfig(parsed);
}

/**
 * Contract retest (SPEC §5): strip all contract.* events, declare the given contract,
 * wire checkpoint evidence deterministically (κ annotations from the trace's own
 * events), and re-project records. The on-disk trace is never modified.
 */
function rebuildTraceWithContract(trace: AgentTrace, config: ContractConfig): AgentTrace {
  if (!Array.isArray((trace as { events?: unknown }).events)) {
    throw new Error(`--contract requires a canonical trace with events (schema 0.0.5); ${trace.runId ?? "(unknown)"} is not.`);
  }
  const runId = trace.runId;
  const KAPPA_ANNOTATION_TYPES = new Set(["reflection.created", "reflection.resolved", "correction.applied", "claim.created"]);
  const kept = trace.events.filter(
    (event: AgentEvent) => !event.type.startsWith("contract.") && !KAPPA_ANNOTATION_TYPES.has(event.type)
  );
  const contractEvent = contractEventFromConfig(config, runId, Date.now());
  const annotations = extractAnnotations(kept, config.kappaTier);
  const wired = wireCheckpointsFromConfig(kept, annotations, config);
  const lastEvent = kept[kept.length - 1];
  // κ proposals re-derived fresh each retest and spliced in (constraint #3); old
  // annotation events were stripped above so retried contracts never double-count.
  const finalEvents = lastEvent ? [...kept, contractEvent, ...annotations, ...wired] : [contractEvent, ...annotations, ...wired];

  const recorder = new TraceRecorder(runId, { name: trace.agent.name, adapter: trace.agent.adapter });
  return recorder.createTrace(finalEvents, projectAgentDOM(finalEvents)) as AgentTrace;
}

function reporterFromArgs(args: string[], config: AgentWrightConfig): Reporter {
  const value = flagValue(args, "--reporter") ?? config.reporter ?? defaultConfig.reporter;
  if (value !== "line" && value !== "json") throw new Error(`Unknown reporter: ${value}`);
  return value;
}

async function writeOutputArtifacts(
  outputDir: string,
  run: TestRunResult,
  reportOutput: string | undefined,
  tracesForReport: Map<string, AgentTrace>
): Promise<void> {
  await mkdir(outputDir, { recursive: true });
  await writeFile(join(outputDir, "results.json"), `${JSON.stringify(run, null, 2)}\n`, "utf8");

  if (reportOutput) {
    const reports: string[] = [];
    for (const trace of tracesForReport.values()) {
      reports.push(generateMarkdownReport(trace));
    }
    await mkdir(dirname(reportOutput), { recursive: true });
    await writeFile(reportOutput, `${reports.join("\n\n---\n\n")}\n`, "utf8");
  }
}

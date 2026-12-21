import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { TraceRecorder, projectAgentDOM, type AgentEvent, type AgentTrace, type FinishReason } from "@agentwright/core";
import { buildJudgedWith, checkpointEvaluator, contractEventFromConfig, extractAnnotations, extractLedgerEntries, parseAlignmentCompanion, parseContractConfig, resolveDeclaredTestCommands, spliceWiringBeforeRunFinished, stripWiringEvents, wireCheckpointsFromConfig, type AlignmentCompanion, type ContractConfig, type JudgedWith } from "@agentwright/adapters";
import { generateMarkdownReport } from "../index.js";
import { flagValue, hasFlag, positionalArgs } from "../cli/args.js";
import { defaultConfig, loadConfig, loadContractConfig } from "../cli/config.js";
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
      const trace = contractConfig
        ? rebuildTraceWithContract(loaded, contractConfig, await ledgerRunRootFor(file, contractConfig), await alignmentCompanionFor(file))
        : loaded;
      tracesForReport.set(file, trace);
      const inspection = inspectTrace(trace);
      results.push({ file, status: inspection.blockers.length > 0 ? "failed" : "passed", inspection });
    }

    const run = summarizeRun(results, judgedWithForRun([...tracesForReport.values()]));
    await writeOutputArtifacts(outputDir, run, reportOutput, tracesForReport);

    if (json) {
      console.log(JSON.stringify(run, null, 2));
    } else {
      console.log(formatLineRun(run, outputDir, reportOutput));
    }

    process.exitCode = run.failed > 0 ? 2 : 0;
  }
};

/**
 * Contract retest (SPEC §5): strip all contract.* events, declare the given contract,
 * wire checkpoint evidence deterministically (κ annotations from the trace's own
 * events), and re-project records. The on-disk trace is never modified.
 */
function rebuildTraceWithContract(trace: AgentTrace, config: ContractConfig, runRoot: string, alignment?: AlignmentCompanion | null): AgentTrace {
  if (!Array.isArray((trace as { events?: unknown }).events)) {
    throw new Error(`--contract requires a canonical trace with events (schema 0.0.6); ${trace.runId ?? "(unknown)"} is not.`);
  }
  const runId = trace.runId;
  const kept = stripWiringEvents(trace.events);
  const contractEvent = contractEventFromConfig(config, runId, Date.now());
  // Annotations derive from the same logical session body as the import chains
  // (which is where the raw layer no longer exists; the retest sees only the trace
  // body, so an already-inferred finishReason is carried forward as-is — same
  // session, same inference. No re-inference, no fabrication for old traces.)
  const finishReason = (trace.result as { finishReason?: FinishReason }).finishReason;
  // κ extraction is a LEGACY service (zero-vocab retirement): only 0.0.4/0.0.5
  // contracts keep the annotation pipeline on the retest chain — the 0.0.6+
  // judgment paths consume no κ candidates, and the 0.0.7 line additionally stops
  // PRODUCING them. Legacy replay stays byte-identical (hard gate 1).
  const annotations =
    config.version === "0.0.4" || config.version === "0.0.5"
      ? extractAnnotations([...kept, contractEvent], config.kappaTier)
      : [];
  // Zero-vocab verify resolution (frozen criteria zero-vocab §1.2): same
  // resolution as the import chain — contract declaration first, run_root
  // package.json fallback second, honest unavailability third.
  const verifyResolution = config.checkpoints.some((checkpoint) => checkpointEvaluator(checkpoint.when.rule) === "verify")
    ? resolveDeclaredTestCommands(config, runRoot)
    : undefined;
  // Ledger extraction (LEDGER-CONTRACT-DESIGN.md v0.5 §2 + SPEC §7.4 M4): gated on
  // the optional `ledger` config field exactly like the import chain — no `ledger`
  // in the config means zero extraction calls and zero ledger.entry events. Old
  // entries were stripped above (stripWiringEvents) so retried contracts never
  // double-count; the re-derivation runs on the stripped body so traceIndex is
  // chain-local to this retest chain ([R3-m16]). runRoot = the session cwd the
  // IMPORT chain recorded (ledger manifest row in the sibling mapping.jsonl), so
  // cross-directory retests resolve the ledger under the session's own root;
  // absent companion → the import-time CLI cwd (pre-M4 behavior). Bad lines are
  // collected (M3), not thrown.
  const ledgerExtraction = config.ledger ? extractLedgerEntries(kept, config.ledger.path, runRoot) : { entries: [], badLines: [] };
  // S2 two-pass wiring ([R4-M15]): entries + runRoot handed to the wire's ledger
  // pass — same runRoot the extractor used so traceIndex stays comparable. The
  // frozen alignment companion (the import chain copied it beside the trace)
  // rides the same context; absent = the degradation semantics (缺证据不构罪,
  // frozen ledger-promotion §3.4). The zero-vocab verify context rides the same
  // context object. Legacy contracts consume neither (zero change).
  const wired = wireCheckpointsFromConfig(
    kept,
    annotations,
    config,
    config.ledger || verifyResolution
      ? {
          entries: ledgerExtraction.entries,
          badLines: ledgerExtraction.badLines,
          runRoot,
          alignment: alignment ?? null,
          verify: verifyResolution
        }
      : undefined
  );
  // κ proposals re-derived fresh each retest (old ones stripped above so retried
  // contracts never double-count); contract re-declaration + wiring splice before
  // run.finished via the shared assembly helper — same shape as import (review F5).
  const finalEvents = spliceWiringBeforeRunFinished(kept, [contractEvent, ...ledgerExtraction.entries, ...annotations, ...wired]);

  const recorder = new TraceRecorder(runId, { name: trace.agent.name, adapter: trace.agent.adapter });
  return recorder.createTrace(finalEvents, projectAgentDOM(finalEvents), finishReason) as AgentTrace;
}

/**
 * M4 (SPEC §7.4): the retest chain keys the ledger under the SAME run root the
 * import chain recorded — the `ledger-manifest` row in the sibling mapping.jsonl
 * (the aw import outDir convention: trace.json + mapping.jsonl). Absent companion
 * (hand-built traces, pre-M4 imports) → the import-time CLI cwd, the pre-M4
 * behavior; contracts without a ledger field never read the file at all, so the
 * 0.0.4/0.0.5 replay paths stay byte-identical.
 */
async function ledgerRunRootFor(tracePath: string, config: ContractConfig): Promise<string> {
  if (!config.ledger) return process.cwd();
  try {
    const mappingPath = join(dirname(tracePath), "mapping.jsonl");
    const lines = (await readFile(mappingPath, "utf8")).split(/\r?\n/);
    for (const line of lines) {
      if (!line.trim()) continue;
      try {
        const row = JSON.parse(line) as { kind?: unknown; runRoot?: unknown };
        if (row.kind === "ledger-manifest" && typeof row.runRoot === "string" && row.runRoot.length > 0) {
          return row.runRoot;
        }
      } catch {
        // Malformed row → keep scanning (the manifest row is not a judgment input).
      }
    }
  } catch {
    // No mapping.jsonl companion → fall through to the CLI cwd.
  }
  return process.cwd();
}

/**
 * S2 (LEDGER-PROMOTION-DESIGN.md v0.2 §7 B2/M7): the frozen alignment companion
 * the IMPORT chain copied beside the trace (`alignment.json` in the aw import
 * outDir). Absent or unreadable → null = the frozen "缺证据不构罪" degradation
 * (vacuous satisfied, alignmentStatus "unavailable") — never a crash, never a
 * kill. Hand-built traces (no companion) keep their pre-S2 behavior.
 */
async function alignmentCompanionFor(tracePath: string): Promise<AlignmentCompanion | null> {
  try {
    const companionPath = join(dirname(tracePath), "alignment.json");
    const discovery = parseAlignmentCompanion(await readFile(companionPath, "utf8"));
    return discovery.companion;
  } catch {
    return null;
  }
}

/**
 * P5 judgedWith provenance (CHANGELOG "pending P5"): the stamp is computed fresh at
 * test time from the live registry — registryVersion and predicateTableHash come from
 * the loaded module, contractVersion from the contract records the evaluated traces
 * actually declare (the applied --contract config after a retest, since the rebuild
 * re-declares it). It is never read back from a previous results.json or an old
 * trace stamp — a retest over the same output dir overwrites, it does not copy.
 */
function judgedWithForRun(traces: AgentTrace[]): JudgedWith {
  const versions = new Set<string>();
  for (const trace of traces) {
    if ("contracts" in trace) {
      for (const contract of trace.contracts) versions.add(contract.version);
    }
  }
  const contractVersion = versions.size === 0 ? null : [...versions].sort().join(",");
  return buildJudgedWith(contractVersion);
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
      reports.push(generateMarkdownReport(trace, run.judgedWith));
    }
    await mkdir(dirname(reportOutput), { recursive: true });
    await writeFile(reportOutput, `${reports.join("\n\n---\n\n")}\n`, "utf8");
  }
}

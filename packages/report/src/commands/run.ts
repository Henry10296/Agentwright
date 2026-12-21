import { access, copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";
import { generateMarkdownReport } from "../index.js";
import { flagValue, positionalArgs } from "../cli/args.js";
import { formatFineCheck, runFineCheck, type FineCheckName } from "../cli/checks.js";
import { readTrace } from "../cli/traces.js";
import type { CliCommand } from "../cli/types.js";

type RunSpec = {
  name?: string;
  outDir?: string;
  traces?: RunTraceSpec[];
  checks?: RunCheckSpec[];
  readme?: string;
};

type RunTraceSpec = {
  trace: string;
  label?: string;
  report?: string;
  copyTo?: string;
};

type RunCheckSpec = {
  expectedExit: 0 | 2;
  gate: FineCheckName;
  trace: string;
};

export const runCommand: CliCommand = {
  name: "run",
  summary: "Run an AgentWright trace scenario",
  help: [
    "Usage:",
    "  agentwright run <run.json> [--out <directory>]",
    "",
    "Runs a declared AgentWright trace scenario: reads real trace JSON files, writes reports,",
    "generates scenario.json, and checks expected gates. It does not synthesize agent behavior."
  ],
  async run(args: string[]): Promise<void> {
    const specPath = positionalArgs(args)[0];
    if (!specPath) throw new Error("Usage: agentwright run <run.json> [--out <directory>]");

    const specDir = dirname(resolve(specPath));
    const spec = JSON.parse(await readFile(specPath, "utf8")) as RunSpec;
    const outDir = resolvePath(process.cwd(), flagValue(args, "--out") ?? spec.outDir ?? dirname(specPath));
    const traceSpecs = normalizeTraceSpecs(spec);

    await mkdir(outDir, { recursive: true });

    const traces = [];
    for (const item of traceSpecs) {
      const sourcePath = resolvePath(specDir, item.trace);
      await assertReadableTrace(sourcePath, item.trace);
      const trace = await readTrace(sourcePath);
      const outputTrace = item.copyTo ? resolvePath(outDir, item.copyTo) : sourcePath;

      if (item.copyTo) {
        await mkdir(dirname(outputTrace), { recursive: true });
        await copyFile(sourcePath, outputTrace);
      }

      if (item.report) {
        const reportPath = resolvePath(outDir, item.report);
        await mkdir(dirname(reportPath), { recursive: true });
        await writeFile(reportPath, `${generateMarkdownReport(trace)}\n`, "utf8");
      }

      traces.push({ item, trace, sourcePath, outputTrace });
    }

    const scenario = {
      name: spec.name ?? basename(specPath, ".json"),
      outDir,
      traces: traces.map(({ item, trace, sourcePath, outputTrace }) => ({
        label: item.label,
        trace: relative(outDir, outputTrace) || basename(outputTrace),
        source: relative(outDir, sourcePath) || basename(sourcePath),
        runId: trace.runId,
        schemaVersion: trace.schemaVersion,
        status: trace.result.status,
        report: item.report
      })),
      checks: (spec.checks ?? []).map((check) => ({
        expectedExit: check.expectedExit,
        gate: check.gate,
        trace: check.trace
      }))
    };

    await writeFile(join(outDir, "scenario.json"), `${JSON.stringify(scenario, null, 2)}\n`, "utf8");
    if (spec.readme) await writeFile(join(outDir, "README.md"), ensureTrailingNewline(spec.readme), "utf8");

    for (const check of spec.checks ?? []) {
      // Runtime string check on purpose: run.json is user JSON, so a stale spec
      // can still name a retired gate even though the type no longer allows it.
      const declaredGate = check.gate as string;
      if (declaredGate === "reflection" || declaredGate === "correction") {
        throw new Error(
          `run.json gate "${check.gate}" was removed in 0.4.0 (κ fine-check retirement; SPEC §7.4/§8). ` +
            `Use one of: intent, evidence, trajectory, commit.`
        );
      }
      const trace = resolveCheckTrace(traces, check);
      const result = runFineCheck(trace, check.gate);
      const actualExit = result.status === "passed" ? 0 : 2;
      if (actualExit !== check.expectedExit) {
        throw new Error(`Expected ${check.gate} exit ${check.expectedExit}, got ${actualExit} for ${check.trace}\n${formatFineCheck(result)}`);
      }
    }

    console.log(`AgentWright run checked: ${outDir}`);
  }
};

function normalizeTraceSpecs(spec: RunSpec): RunTraceSpec[] {
  if (spec.traces && spec.traces.length > 0) return spec.traces;
  throw new Error("run.json must declare traces[]. aw run does not start adapters or synthesize trace events.");
}

async function assertReadableTrace(path: string, displayPath: string): Promise<void> {
  try {
    await access(path);
  } catch {
    throw new Error(`Trace file not found for aw run: ${displayPath}. Record or generate a real trace first.`);
  }
}

function resolveCheckTrace(traces: { item: RunTraceSpec; trace: Awaited<ReturnType<typeof readTrace>>; sourcePath: string; outputTrace: string }[], check: RunCheckSpec) {
  const found = traces.find(({ item, sourcePath, outputTrace }) => {
    return check.trace === item.trace || check.trace === item.copyTo || check.trace === basename(sourcePath) || check.trace === basename(outputTrace);
  });
  if (!found) throw new Error(`Check trace is not declared in traces[]: ${check.trace}`);
  return found.trace;
}

function resolvePath(baseDir: string, value: string): string {
  return isAbsolute(value) ? value : resolve(baseDir, value);
}

function ensureTrailingNewline(value: string): string {
  return value.endsWith("\n") ? value : `${value}\n`;
}

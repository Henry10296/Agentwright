import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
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
    "  agentwright test [trace-or-dir...] [--config agentwright.config.json] [--reporter line|json] [--output test-results/agentwright] [--report report.md] [--json]",
    "",
    "Runs AgentWright meta-tests against trace files or directories."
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

    const results = [];
    for (const file of files) {
      const trace = await readTrace(file);
      const inspection = inspectTrace(trace);
      results.push({ file, status: inspection.blockers.length > 0 ? "failed" : "passed", inspection } as const);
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
};

function reporterFromArgs(args: string[], config: AgentWrightConfig): Reporter {
  const value = flagValue(args, "--reporter") ?? config.reporter ?? defaultConfig.reporter;
  if (value !== "line" && value !== "json") throw new Error(`Unknown reporter: ${value}`);
  return value;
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

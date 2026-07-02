import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { generateMarkdownReport } from "../index.js";
import { flagValue, positionalArgs } from "../cli/args.js";
import { readTrace } from "../cli/traces.js";
import type { CliCommand } from "../cli/types.js";

export const reportCommand: CliCommand = {
  name: "report",
  summary: "Generate a markdown trace report",
  help: [
    "Usage:",
    "  agentwright report <trace.json> --out <report.md>",
    "",
    "Writes a markdown report for one trace."
  ],
  async run(args: string[]): Promise<void> {
    const input = positionalArgs(args)[0];
    const output = flagValue(args, "--out");
    if (!input || !output) throw new Error("Usage: agentwright report <trace.json> --out <report.md>");

    const trace = await readTrace(input);
    const report = generateMarkdownReport(trace);
    await mkdir(dirname(output), { recursive: true });
    await writeFile(output, `${report}\n`, "utf8");
    console.log(`Wrote ${output}`);
  }
};

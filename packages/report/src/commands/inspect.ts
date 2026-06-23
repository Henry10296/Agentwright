import { flagValue, hasFlag, positionalArgs } from "../cli/args.js";
import { formatInspection } from "../cli/format.js";
import { inspectTrace, readTrace } from "../cli/traces.js";
import type { CliCommand } from "../cli/types.js";

export const inspectCommand: CliCommand = {
  name: "inspect",
  summary: "Inspect one trace",
  help: [
    "Usage:",
    "  agentwright inspect <trace.json> [--json]",
    "",
    "Prints contract, gate, blocker, and reflection details for one trace."
  ],
  async run(args: string[]): Promise<void> {
    const input = positionalArgs(args)[0];
    if (!input) throw new Error("Usage: agentwright inspect <trace.json> [--json]");

    const trace = await readTrace(input);
    const inspection = inspectTrace(trace);
    if (hasFlag(args, "--json") || flagValue(args, "--reporter") === "json") {
      console.log(JSON.stringify(inspection, null, 2));
    } else {
      console.log(formatInspection(inspection));
    }
    process.exitCode = inspection.blockers.length > 0 ? 2 : 0;
  }
};

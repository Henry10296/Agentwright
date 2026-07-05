import { positionalArgs } from "../cli/args.js";
import { formatFineCheck, runFineCheck } from "../cli/checks.js";
import { readTrace } from "../cli/traces.js";
import type { CliCommand } from "../cli/types.js";

export const checkCorrectionCommand: CliCommand = {
  name: "check-correction",
  summary: "Check correction closure",
  hidden: true,
  help: ["Usage:", "  agentwright check-correction <trace.json>", "", "Legacy alias. Prefer: agentwright check correction <trace.json>"],
  async run(args: string[]): Promise<void> {
    const input = positionalArgs(args)[0];
    if (!input) throw new Error("Usage: agentwright check-correction <trace.json>");
    const result = runFineCheck(await readTrace(input), "correction");
    console.log(formatFineCheck(result));
    process.exitCode = result.status === "passed" ? 0 : 2;
  }
};

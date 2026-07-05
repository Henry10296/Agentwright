import { positionalArgs } from "../cli/args.js";
import { formatFineCheck, runFineCheck } from "../cli/checks.js";
import { readTrace } from "../cli/traces.js";
import type { CliCommand } from "../cli/types.js";

export const checkTrajectoryCommand: CliCommand = {
  name: "check-trajectory",
  summary: "Check trajectory quality",
  hidden: true,
  help: ["Usage:", "  agentwright check-trajectory <trace.json>", "", "Legacy alias. Prefer: agentwright check trajectory <trace.json>"],
  async run(args: string[]): Promise<void> {
    const input = positionalArgs(args)[0];
    if (!input) throw new Error("Usage: agentwright check-trajectory <trace.json>");
    const result = runFineCheck(await readTrace(input), "trajectory");
    console.log(formatFineCheck(result));
    process.exitCode = result.status === "passed" ? 0 : 2;
  }
};

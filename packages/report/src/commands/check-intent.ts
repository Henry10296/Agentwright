import { positionalArgs } from "../cli/args.js";
import { formatFineCheck, runFineCheck } from "../cli/checks.js";
import { readTrace } from "../cli/traces.js";
import type { CliCommand } from "../cli/types.js";

export const checkIntentCommand: CliCommand = {
  name: "check-intent",
  summary: "Check captured intent and criteria",
  hidden: true,
  help: ["Usage:", "  agentwright check-intent <trace.json>", "", "Legacy alias. Prefer: agentwright check intent <trace.json>"],
  async run(args: string[]): Promise<void> {
    const input = positionalArgs(args)[0];
    if (!input) throw new Error("Usage: agentwright check-intent <trace.json>");
    const result = runFineCheck(await readTrace(input), "intent");
    console.log(formatFineCheck(result));
    process.exitCode = result.status === "passed" ? 0 : 2;
  }
};

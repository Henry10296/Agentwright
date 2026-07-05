import { positionalArgs } from "../cli/args.js";
import { formatFineCheck, runFineCheck } from "../cli/checks.js";
import { readTrace } from "../cli/traces.js";
import type { CliCommand } from "../cli/types.js";

export const checkReflectionCommand: CliCommand = {
  name: "check-reflection",
  summary: "Check self-reflection coverage",
  hidden: true,
  help: ["Usage:", "  agentwright check-reflection <trace.json>", "", "Legacy alias. Prefer: agentwright check reflection <trace.json>"],
  async run(args: string[]): Promise<void> {
    const input = positionalArgs(args)[0];
    if (!input) throw new Error("Usage: agentwright check-reflection <trace.json>");
    const result = runFineCheck(await readTrace(input), "reflection");
    console.log(formatFineCheck(result));
    process.exitCode = result.status === "passed" ? 0 : 2;
  }
};

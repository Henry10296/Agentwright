import { positionalArgs } from "../cli/args.js";
import { formatFineCheck, runFineCheck } from "../cli/checks.js";
import { readTrace } from "../cli/traces.js";
import type { CliCommand } from "../cli/types.js";

export const checkCommitCommand: CliCommand = {
  name: "check-commit",
  summary: "Check commit readiness gates",
  help: ["Usage:", "  agentwright check-commit <trace.json>", "", "Runs intent, evidence, trajectory, reflection, correction, and commit gate checks."],
  async run(args: string[]): Promise<void> {
    const input = positionalArgs(args)[0];
    if (!input) throw new Error("Usage: agentwright check-commit <trace.json>");
    const result = runFineCheck(await readTrace(input), "commit");
    console.log(formatFineCheck(result));
    process.exitCode = result.status === "passed" ? 0 : 2;
  }
};

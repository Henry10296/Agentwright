import { positionalArgs } from "../cli/args.js";
import { formatFineCheck, runFineCheck } from "../cli/checks.js";
import { readTrace } from "../cli/traces.js";
import type { CliCommand } from "../cli/types.js";

export const checkEvidenceCommand: CliCommand = {
  name: "check-evidence",
  summary: "Check evidence-backed behavior",
  hidden: true,
  help: ["Usage:", "  agentwright check-evidence <trace.json>", "", "Legacy alias. Prefer: agentwright check evidence <trace.json>"],
  async run(args: string[]): Promise<void> {
    const input = positionalArgs(args)[0];
    if (!input) throw new Error("Usage: agentwright check-evidence <trace.json>");
    const result = runFineCheck(await readTrace(input), "evidence");
    console.log(formatFineCheck(result));
    process.exitCode = result.status === "passed" ? 0 : 2;
  }
};

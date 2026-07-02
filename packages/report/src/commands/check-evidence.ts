import { positionalArgs } from "../cli/args.js";
import { formatFineCheck, runFineCheck } from "../cli/checks.js";
import { readTrace } from "../cli/traces.js";
import type { CliCommand } from "../cli/types.js";

export const checkEvidenceCommand: CliCommand = {
  name: "check-evidence",
  summary: "Check evidence-backed behavior",
  help: ["Usage:", "  agentwright check-evidence <trace.json>", "", "Checks validations, feedback, claims, and evidence bundles."],
  async run(args: string[]): Promise<void> {
    const input = positionalArgs(args)[0];
    if (!input) throw new Error("Usage: agentwright check-evidence <trace.json>");
    const result = runFineCheck(await readTrace(input), "evidence");
    console.log(formatFineCheck(result));
    process.exitCode = result.status === "passed" ? 0 : 2;
  }
};

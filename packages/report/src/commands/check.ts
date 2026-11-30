import { flagValue, hasFlag, positionalArgs } from "../cli/args.js";
import { formatFineCheck, runFineCheck, type FineCheckName } from "../cli/checks.js";
import { readTrace } from "../cli/traces.js";
import type { CliCommand } from "../cli/types.js";

const checkNames = new Set(["intent", "evidence", "trajectory", "reflection", "correction", "commit"]);

export const checkCommand: CliCommand = {
  name: "check",
  summary: "Run a fine-grained behavior check",
  help: [
    "Usage:",
    "  agentwright check <intent|evidence|trajectory|reflection|correction|commit> <trace.json>",
    "",
    "Runs one fine-grained AgentWright behavior gate."
  ],
  async run(args: string[]): Promise<void> {
    const positionals = positionalArgs(args);
    const name = positionals[0];
    const input = positionals[1];
    if (!name || !checkNames.has(name) || !input) {
      throw new Error("Usage: agentwright check <intent|evidence|trajectory|reflection|correction|commit> <trace.json>");
    }

    const result = runFineCheck(await readTrace(input), name as FineCheckName);
    if (hasFlag(args, "--json") || flagValue(args, "--reporter") === "json") {
      console.log(JSON.stringify(result, null, 2));
    } else {
      console.log(formatFineCheck(result));
    }
    process.exitCode = result.status === "passed" ? 0 : 2;
  }
};

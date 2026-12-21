import { flagValue, hasFlag, positionalArgs } from "../cli/args.js";
import { formatFineCheck, runFineCheck, type FineCheckName } from "../cli/checks.js";
import { readTrace } from "../cli/traces.js";
import type { CliCommand } from "../cli/types.js";

const checkNames = new Set(["intent", "evidence", "trajectory", "commit"]);

/** Gates removed with the 0.4.0 κ fine-check retirement — named, not silently unknown. */
const removedGates = new Set(["reflection", "correction"]);

export const checkCommand: CliCommand = {
  name: "check",
  summary: "Run a fine-grained behavior check",
  help: [
    "Usage:",
    "  agentwright check <intent|evidence|trajectory|commit> <trace.json>",
    "",
    "Runs one fine-grained AgentWright behavior gate.",
    "The reflection/correction gates were removed in 0.4.0 (κ fine-check retirement)."
  ],
  async run(args: string[]): Promise<void> {
    const positionals = positionalArgs(args);
    const name = positionals[0];
    const input = positionals[1];
    if (name && removedGates.has(name)) {
      throw new Error(
        `check gate "${name}" was removed in 0.4.0 (κ fine-check retirement; SPEC §7.4/§8). ` +
          `Use one of: intent, evidence, trajectory, commit.`
      );
    }
    if (!name || !checkNames.has(name) || !input) {
      throw new Error("Usage: agentwright check <intent|evidence|trajectory|commit> <trace.json>");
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

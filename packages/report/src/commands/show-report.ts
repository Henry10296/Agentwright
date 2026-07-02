import { readFile } from "node:fs/promises";
import { positionalArgs } from "../cli/args.js";
import type { CliCommand } from "../cli/types.js";

export const showReportCommand: CliCommand = {
  name: "show-report",
  summary: "Print saved runner results",
  help: [
    "Usage:",
    "  agentwright show-report [test-results/agentwright/results.json]",
    "",
    "Prints a saved AgentWright test result JSON file."
  ],
  async run(args: string[]): Promise<void> {
    const input = positionalArgs(args)[0] ?? "test-results/agentwright/results.json";
    const content = await readFile(input, "utf8");
    console.log(content);
  }
};

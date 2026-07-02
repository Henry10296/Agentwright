import { writeFile } from "node:fs/promises";
import { flagValue } from "../cli/args.js";
import { defaultConfig } from "../cli/config.js";
import type { AgentWrightConfig, CliCommand } from "../cli/types.js";

export const initCommand: CliCommand = {
  name: "init",
  summary: "Create agentwright.config.json",
  help: [
    "Usage:",
    "  agentwright init [--config agentwright.config.json]",
    "",
    "Writes a starter AgentWright CLI config."
  ],
  async run(args: string[]): Promise<void> {
    const output = flagValue(args, "--config") ?? "agentwright.config.json";
    const config: AgentWrightConfig = {
      testDir: "docs/experiments",
      testMatch: [...defaultConfig.testMatch],
      reporter: "line",
      outputDir: "test-results/agentwright"
    };
    await writeFile(output, `${JSON.stringify(config, null, 2)}\n`, "utf8");
    console.log(`Wrote ${output}`);
  }
};

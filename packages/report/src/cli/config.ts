import { readFile } from "node:fs/promises";
import type { AgentWrightConfig } from "./types.js";

export const defaultConfig: Required<AgentWrightConfig> = {
  testDir: ".agentwright/traces",
  testMatch: ["trace.json", "*-trace.json", "*.trace.json", "*.awtrace.json"],
  reporter: "line",
  outputDir: "test-results/agentwright",
  report: "",
  contractPath: ""
};

export async function loadConfig(configPath?: string): Promise<AgentWrightConfig> {
  const path = configPath ?? "agentwright.config.json";
  try {
    const content = await readFile(path, "utf8");
    return { ...defaultConfig, ...(JSON.parse(content) as AgentWrightConfig) };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return { ...defaultConfig };
    throw error;
  }
}

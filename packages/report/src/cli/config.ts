import { readFile } from "node:fs/promises";
import { parseContractConfig, type ContractConfig } from "@agentwright/adapters";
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

/** Shared by `aw test --contract` and `aw import --contract` so both chains wrap errors identically (review F12). */
export async function loadContractConfig(path: string): Promise<ContractConfig> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    throw new Error(
      `Cannot read contract config ${path}: ${error instanceof Error ? error.message : String(error)}. ` +
        `0.0.4/0.0.5 contracts removed in 0.4.0; use the 0.0.7 default.`
    );
  }
  return parseContractConfig(parsed);
}

import { AgentRun, type AgentAdapter } from "./agent-run.js";

export type ToolAdapter = (...args: unknown[]) => unknown;

export type AgentContextOptions = {
  memory?: "isolated" | "shared";
  tools?: Record<string, ToolAdapter | "mocked" | "disabled">;
  budget?: { maxSteps?: number; maxCostUSD?: number };
  seed?: number;
  traceDir?: string;
};

export class AgentContext {
  constructor(readonly options: AgentContextOptions = {}) {}

  async newRun(agent: string | AgentAdapter): Promise<AgentRun> {
    return new AgentRun(this, agent);
  }

  async dispose(): Promise<void> {
    // Reserved for future resource cleanup.
  }
}


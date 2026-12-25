import type { AgentTrace } from "@agentwright/core";
import type { JudgedWith } from "@agentwright/adapters";

export type Reporter = "line" | "json";

export type AgentWrightConfig = {
  testDir?: string;
  testMatch?: string[];
  reporter?: Reporter;
  outputDir?: string;
  report?: string;
  /** Contract config file to apply when testing traces that carry no wiring (aw init writes agentwright.contract.json). */
  contractPath?: string;
};

export type TraceInspection = {
  runId: string;
  schemaVersion: AgentTrace["schemaVersion"];
  status: string;
  contracts: Array<{ id: string; status: string }>;
  gates: Array<{ id: string; before: string; status: string; violations: string[] }>;
  reflections: Array<{ id: string; severity: string; reason: string; suggestedFix: string; targetEventIds: string[] }>;
  /** Pass-shaped UNVERIFIED verify checkpoints (0.4.1): never a blocker, never silent — the marker text must render. */
  unverified: Array<{ checkpointId: string; note: string }>;
  blockers: string[];
};

export type TestCaseResult = {
  file: string;
  status: "passed" | "failed";
  inspection: TraceInspection;
};

export type TestRunResult = {
  status: "passed" | "failed";
  total: number;
  passed: number;
  failed: number;
  results: TestCaseResult[];
  /** Provenance stamp (P5): which schema/contract/registry version produced these verdicts. */
  judgedWith: JudgedWith;
};

export type CliCommand = {
  name: string;
  summary: string;
  help: string[];
  hidden?: boolean;
  run(args: string[]): Promise<void>;
};

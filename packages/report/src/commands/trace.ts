import { positionalArgs } from "../cli/args.js";
import { readTrace } from "../cli/traces.js";
import type { CliCommand } from "../cli/types.js";

export const traceCommand: CliCommand = {
  name: "trace",
  summary: "List or show trace records",
  help: [
    "Usage:",
    "  agentwright trace list <trace.json>",
    "  agentwright trace show <role> <id> <trace.json>",
    "",
    "Lists trace records or prints one record as JSON."
  ],
  async run(args: string[]): Promise<void> {
    const positionals = positionalArgs(args);
    const action = positionals[0];
    if (action === "list") {
      const input = positionals[1];
      if (!input) throw new Error("Usage: agentwright trace list <trace.json>");
      const trace = await readTrace(input);
      console.log(formatTraceList(trace));
      return;
    }
    if (action === "show") {
      const role = positionals[1];
      const id = positionals[2];
      const input = positionals[3];
      if (!role || !id || !input) throw new Error("Usage: agentwright trace show <role> <id> <trace.json>");
      const trace = await readTrace(input);
      const record = findRecord(trace, role, id);
      if (!record) throw new Error(`Trace record not found: ${role}:${id}`);
      console.log(JSON.stringify(record, null, 2));
      return;
    }

    throw new Error("Usage: agentwright trace <list|show> ...");
  }
};

function formatTraceList(trace: Awaited<ReturnType<typeof readTrace>>): string {
  const groups = recordGroups(trace);
  const lines = [`Trace: ${trace.runId}`, `Schema: ${trace.schemaVersion}`, ""];
  for (const group of groups) {
    lines.push(`${group.role}: ${group.records.length}`);
    for (const record of group.records) lines.push(`  - ${record.id}`);
  }
  return lines.join("\n");
}

function findRecord(trace: Awaited<ReturnType<typeof readTrace>>, role: string, id: string): unknown {
  return recordGroups(trace)
    .find((group) => group.role === role || group.aliases.includes(role))
    ?.records.find((record) => record.id === id)?.value;
}

function recordGroups(trace: Awaited<ReturnType<typeof readTrace>>): Array<{ role: string; aliases: string[]; records: Array<{ id: string; value: unknown }> }> {
  const groups: Array<{ role: string; aliases: string[]; records: Array<{ id: string; value: unknown }> }> = [];
  if ("intents" in trace) groups.push({ role: "intent", aliases: ["intents"], records: trace.intents.map((item) => ({ id: item.intentId, value: item })) });
  if ("validations" in trace) groups.push({ role: "validation", aliases: ["validations"], records: trace.validations.map((item) => ({ id: item.validationId, value: item })) });
  if ("feedback" in trace) groups.push({ role: "feedback", aliases: ["feedback"], records: trace.feedback.map((item) => ({ id: item.feedbackId, value: item })) });
  if ("trajectories" in trace) groups.push({ role: "trajectory", aliases: ["trajectories"], records: trace.trajectories.map((item) => ({ id: item.trajectoryId, value: item })) });
  if ("trajectoryFindings" in trace) {
    groups.push({ role: "trajectory_finding", aliases: ["trajectory-finding", "trajectory-findings"], records: trace.trajectoryFindings.map((item) => ({ id: item.findingId, value: item })) });
  }
  if ("contracts" in trace) groups.push({ role: "contract", aliases: ["contracts"], records: trace.contracts.map((item) => ({ id: item.contractId, value: item })) });
  if ("contractViolations" in trace) {
    groups.push({ role: "contract_violation", aliases: ["contract-violation", "contract-violations"], records: trace.contractViolations.map((item) => ({ id: item.violationId, value: item })) });
  }
  if ("reflections" in trace) groups.push({ role: "reflection", aliases: ["reflections"], records: trace.reflections.map((item) => ({ id: item.reflectionId, value: item })) });
  if ("corrections" in trace) groups.push({ role: "correction", aliases: ["corrections"], records: trace.corrections.map((item) => ({ id: item.correctionId, value: item })) });
  return groups;
}

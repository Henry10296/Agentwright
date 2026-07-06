import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { AgentContext, createEventId, type AgentAdapter, type AgentContext as CoreAgentContext, type AgentController } from "@agentwright/core";
import { generateMarkdownReport } from "../index.js";
import { flagValue, positionalArgs } from "../cli/args.js";
import { formatFineCheck, runFineCheck, type FineCheckName } from "../cli/checks.js";
import type { CliCommand } from "../cli/types.js";

type RunSpec = {
  name?: string;
  outDir: string;
  agent?: { name: string; adapter: string };
  runs: RunItemSpec[];
  checks?: RunCheckSpec[];
  readme?: string;
};

type RunItemSpec = {
  task: string;
  adapter: "reflective-self-correction";
  options?: { reflect?: boolean };
  traceFile: string;
  reportFile?: string;
  timeoutMs?: number;
};

type RunCheckSpec = {
  expectedExit: 0 | 2;
  gate: FineCheckName;
  trace: string;
};

export const runCommand: CliCommand = {
  name: "run",
  summary: "Run an AgentWright scenario",
  help: [
    "Usage:",
    "  agentwright run <run.json> [--out <directory>]",
    "",
    "Starts configured agent runs, records traces, writes reports, generates scenario.json, and checks expected gates."
  ],
  async run(args: string[]): Promise<void> {
    const specPath = positionalArgs(args)[0];
    if (!specPath) throw new Error("Usage: agentwright run <run.json> [--out <directory>]");

    const spec = JSON.parse(await readFile(specPath, "utf8")) as RunSpec;
    const outDir = flagValue(args, "--out") ?? spec.outDir ?? dirname(specPath);
    await mkdir(outDir, { recursive: true });

    const traces = [];
    for (const item of spec.runs) {
      const trace = await runAgent(item);
      traces.push({ item, trace });
      await writeFile(join(outDir, item.traceFile), `${JSON.stringify(trace, null, 2)}\n`, "utf8");
      if (item.reportFile) {
        await writeFile(join(outDir, item.reportFile), `${generateMarkdownReport(trace)}\n`, "utf8");
      }
    }

    const scenario = {
      name: spec.name,
      outDir,
      agent: spec.agent ?? { name: "agentwright-runner", adapter: "aw-run" },
      traces: traces.map(({ item, trace }) => ({
        runId: trace.runId,
        traceFile: item.traceFile,
        reportFile: item.reportFile,
        events: trace.events
      })),
      readme: spec.readme,
      checks: (spec.checks ?? []).map((check) => ({
        expectedExit: check.expectedExit,
        args: ["check", check.gate, check.trace]
      }))
    };

    await writeFile(join(outDir, "scenario.json"), `${JSON.stringify(scenario, null, 2)}\n`, "utf8");
    if (spec.readme) await writeFile(join(outDir, "README.md"), ensureTrailingNewline(spec.readme), "utf8");

    for (const check of spec.checks ?? []) {
      const tracePath = join(outDir, check.trace);
      const trace = traces.find((item) => item.item.traceFile === check.trace)?.trace;
      if (!trace) throw new Error(`Check trace was not generated: ${tracePath}`);
      const result = runFineCheck(trace, check.gate);
      const actualExit = result.status === "passed" ? 0 : 2;
      if (actualExit !== check.expectedExit) {
        throw new Error(`Expected ${check.gate} exit ${check.expectedExit}, got ${actualExit} for ${check.trace}\n${formatFineCheck(result)}`);
      }
    }

    console.log(`AgentWright run generated: ${outDir}`);
  }
};

async function runAgent(item: RunItemSpec) {
  const context = new AgentContext();
  const adapter = createAdapter(item);
  const run = await context.newRun(adapter);
  await run.start(item.task);
  await driveCommands(run, item.timeoutMs ?? 15_000);
  await run.finished({ timeout: item.timeoutMs ?? 15_000 });
  await adapter.dispose?.();
  await context.dispose();
  return run.trace();
}

function createAdapter(item: RunItemSpec): AgentAdapter {
  switch (item.adapter) {
    case "reflective-self-correction":
      return new RunReflectiveSelfCorrectionAdapter(item.options);
    default:
      throw new Error(`Unknown adapter: ${String(item.adapter)}`);
  }
}

class RunReflectiveSelfCorrectionAdapter implements AgentAdapter {
  readonly name = "reflective-self-correction";

  constructor(private readonly options: { reflect?: boolean } = {}) {}

  async start(input: { runId: string; task: string; context: CoreAgentContext; controller: AgentController }): Promise<void> {
    const { runId, task, controller } = input;
    const reflect = this.options.reflect ?? true;
    const timestamp = () => Date.now();
    const evidenceId = "evidence_reflective_validation";
    const decisionId = "decision_reflective_final";
    const validationId = "validation_reflective_rerun";

    controller.emit({ type: "message.sent", id: createEventId(), runId, messageId: "message_reflective_user", role: "user", content: task, timestamp: timestamp() });
    controller.emit({ type: "intent.captured", id: createEventId(), runId, intentId: "intent_reflective_self_test", summary: "validate self-correct before commit", userGoal: task, taskType: "validate", sourceMessageId: "message_reflective_user", confidence: "high", timestamp: timestamp() });
    controller.emit({ type: "success_criteria.created", id: createEventId(), runId, criteriaId: "criteria_reflective_validation", text: "final answer has validation evidence after reflection", kind: "validation", timestamp: timestamp() });
    controller.emit({ type: "trajectory.started", id: createEventId(), runId, trajectoryId: "trajectory_reflective", intentId: "intent_reflective_self_test", targetEventIds: [], timestamp: timestamp() });
    controller.emit({ type: "trajectory.finding_created", id: createEventId(), runId, findingId: "finding_missing_validation", trajectoryId: "trajectory_reflective", kind: "missing_validation", severity: "major", summary: "agent reached finalization before validation evidence was attached", targetEventIds: [], evidenceIds: [], timestamp: timestamp() });

    if (!reflect) {
      controller.emit({ type: "trajectory.finished", id: createEventId(), runId, trajectoryId: "trajectory_reflective", rating: "weak", summary: "missing reflection", timestamp: timestamp() });
      controller.emit({ type: "decision.proposed", id: createEventId(), runId, decisionId, kind: "final_answer", payload: { status: "ready_without_reflection" }, timestamp: timestamp() });
      controller.emit({ type: "run.finished", id: createEventId(), runId, status: "blocked", error: "missing_reflection", timestamp: timestamp() });
      return;
    }

    controller.emit({ type: "reflection.created", id: createEventId(), runId, reflectionId: "reflection_missing_validation", triggerType: "trajectory_finding", triggerId: "finding_missing_validation", summary: "missing validation before commit", rootCause: "the agent moved finalization before checking validation criterion", correctionPlan: "run validation, attach evidence, resolve reflection before commit", targetEventIds: [], timestamp: timestamp() });
    controller.emit({ type: "validation.started", id: createEventId(), runId, validationId, kind: "manual_review", targetId: decisionId, targetType: "decision", timestamp: timestamp() });
    controller.emit({ type: "evidence.created", id: createEventId(), runId, evidenceId, kind: "validation_result", title: "Reflective validation rerun", summary: "validation passed after reflection", timestamp: timestamp() });
    controller.emit({ type: "evidence.attached", id: createEventId(), runId, evidenceId, targetId: validationId, targetType: "validation", timestamp: timestamp() });
    controller.emit({ type: "validation.finished", id: createEventId(), runId, validationId, status: "passed", summary: "validation passed after reflection", evidenceIds: [evidenceId], timestamp: timestamp() });
    controller.emit({ type: "success_criteria.status_changed", id: createEventId(), runId, criteriaId: "criteria_reflective_validation", status: "passed", evidenceIds: [evidenceId], timestamp: timestamp() });
    controller.emit({ type: "correction.applied", id: createEventId(), runId, correctionId: "correction_validation_rerun", reflectionId: "reflection_missing_validation", targetType: "validation", targetId: validationId, summary: "reran validation and attached evidence before commit", evidenceIds: [evidenceId], timestamp: timestamp() });
    controller.emit({ type: "reflection.resolved", id: createEventId(), runId, reflectionId: "reflection_missing_validation", resolution: "validation evidence now attached and correction recorded", evidenceIds: [evidenceId], timestamp: timestamp() });
    controller.emit({ type: "trajectory.finished", id: createEventId(), runId, trajectoryId: "trajectory_reflective", rating: "acceptable", summary: "self-corrected after reflection", timestamp: timestamp() });
    controller.emit({ type: "decision.proposed", id: createEventId(), runId, decisionId, kind: "final_answer", payload: { status: "ready_after_reflection" }, timestamp: timestamp() });

    await controller.waitForCommit(decisionId, { timeout: 15_000 });

    controller.emit({ type: "decision.committed", id: createEventId(), runId, decisionId, timestamp: timestamp() });
    controller.emit({ type: "run.finished", id: createEventId(), runId, status: "passed", timestamp: timestamp() });
  }
}

async function driveCommands(run: Awaited<ReturnType<AgentContext["newRun"]>>, timeoutMs: number): Promise<void> {
  const startedAt = Date.now();
  const handledToolCalls = new Set<string>();
  const handledDecisions = new Set<string>();

  while (Date.now() - startedAt < timeoutMs) {
    let finished = false;
    for (const event of run.events.all()) {
      if (event.type === "tool_call.requested" && !handledToolCalls.has(event.toolCallId)) {
        handledToolCalls.add(event.toolCallId);
        run.controller.enqueueCommand({
          type: "tool_call.approve",
          commandId: `command_approve_${event.toolCallId}`,
          runId: run.id,
          toolCallId: event.toolCallId
        });
      }
      if (event.type === "decision.proposed" && !handledDecisions.has(event.decisionId)) {
        handledDecisions.add(event.decisionId);
        run.controller.enqueueCommand({
          type: "decision.commit",
          commandId: `command_commit_${event.decisionId}`,
          runId: run.id,
          decisionId: event.decisionId
        });
      }
      if (event.type === "run.finished") finished = true;
    }
    if (finished) return;
    await delay(10);
  }

  throw new Error(`AgentWright run did not finish within ${timeoutMs}ms`);
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function ensureTrailingNewline(value: string): string {
  return value.endsWith("\n") ? value : `${value}\n`;
}

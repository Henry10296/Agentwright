import { createEventId, type AgentEvent } from "@agentwright/core";
import { KAPPA_FAILURE_OUTPUT_PATTERN, KAPPA_EDIT_TOOL_PATTERN, KAPPA_TEST_COMMAND_PATTERN } from "./kappa.js";
import type { ContractConfig } from "./contract-config.js";

/**
 * Wire engine (SPEC §7.1): contract config -> checkpoint satisfaction events.
 *
 * Deterministic, no model calls. Each checkpoint in the config references a named
 * rule from the registry below; the engine evaluates rules in config order (so
 * `all-satisfied` can depend on earlier results), emitting contract.checkpoint.started /
 * satisfied events for satisfied checkpoints, and evaluates the commit gate when
 * the all-satisfied checkpoint lands. Position + category matching only — no
 * semantic content verification (honesty red line: no evidence -> pending).
 */

type SatisfiedEntry = {
  evidenceIds: string[];
  targetEventIds: string[];
  timestamp: number;
};

type RuleContext = {
  events: AgentEvent[];
  /** κ annotations (reflection.created / correction.applied), not yet spliced. */
  annotations: AgentEvent[];
  /** Checkpoints already satisfied in this wiring pass, by id. */
  satisfied: Map<string, SatisfiedEntry>;
  requestedByToolCallId: Map<string, AgentEvent>;
  eventsById: Map<string, AgentEvent>;
  eventsBySemanticId: Map<string, AgentEvent>;
  reflections: AgentEvent[];
  corrections: AgentEvent[];
  referencedToolCallIds: Set<string>;
};

type CheckpointRule = (context: RuleContext, args: Record<string, unknown>) => SatisfiedEntry | null;

function outputText(output: unknown): string {
  if (typeof output === "string") return output;
  if (output === null || output === undefined) return "";
  try {
    return JSON.stringify(output);
  } catch {
    return String(output);
  }
}

function isTestValidationSuccessEvent(event: AgentEvent, requestedByToolCallId: Map<string, AgentEvent>): boolean {
  if (event.type === "validation.finished" && event.status === "passed") return true;
  if (event.type !== "tool_call.completed") return false;
  if (KAPPA_FAILURE_OUTPUT_PATTERN.test(outputText(event.output))) return false;
  const requested = requestedByToolCallId.get(event.toolCallId);
  const commandText =
    requested?.type === "tool_call.requested" ? outputText(requested.input) : "";
  return KAPPA_TEST_COMMAND_PATTERN.test(commandText) || KAPPA_TEST_COMMAND_PATTERN.test(outputText(event.output));
}

function entry(event: AgentEvent): SatisfiedEntry {
  return { evidenceIds: [event.id], targetEventIds: [event.id], timestamp: event.timestamp };
}

/** 规则注册表：测试项判据的唯一实现位。新判据 = 新规则函数 + registerCheckpointRule。 */
const ruleRegistry = new Map<string, CheckpointRule>();

ruleRegistry.set("message-sent", (context, args) => {
  const role = typeof args.role === "string" ? args.role : "user";
  const min = typeof args.min === "number" ? args.min : 1;
  const matches = context.events.filter((candidate) => candidate.type === "message.sent" && candidate.role === role);
  if (matches.length < min) return null;
  return entry(matches[0]!);
});

ruleRegistry.set("anchored-reflection", (context) => {
  const anchored = context.reflections.find(
    (candidate): candidate is Extract<AgentEvent, { type: "reflection.created" }> =>
      candidate.type === "reflection.created" && candidate.targetEventIds.length > 0
  );
  if (!anchored) return null;
  return {
    evidenceIds: [...anchored.targetEventIds],
    targetEventIds: [...anchored.targetEventIds],
    timestamp: anchored.timestamp
  };
});

/**
 * Unified correction adjudication (SPEC §7.1): κ tiers only propose reflection
 * candidates; whether a proposal counts as "a correction happened" is decided
 * here, identically for every tier, by configurable criteria:
 *   - reference criterion: the reflection's resolved targets include an action event
 *   - position criterion: an action event exists at/after the reflection
 * An action is an event of a configured kind (edit-tool / validation / any-tool).
 */
ruleRegistry.set("correction-applied", (context, args) => {
  const actionKinds = Array.isArray(args.actionKinds) ? (args.actionKinds as string[]) : ["edit-tool", "validation"];
  const acceptReferenceHit = args.acceptReferenceHit !== false;
  const acceptActionAfter = args.acceptActionAfter !== false;

  const isActionEvent = (candidate: AgentEvent): boolean => {
    if (candidate.type === "validation.started" || candidate.type === "validation.finished") {
      return actionKinds.includes("validation");
    }
    if (candidate.type === "tool_call.completed") {
      if (actionKinds.includes("any-tool") && KAPPA_FAILURE_OUTPUT_PATTERN.test(outputText(candidate.output)) === false) {
        return true;
      }
      if (actionKinds.includes("edit-tool") && KAPPA_EDIT_TOOL_PATTERN.test(candidate.tool)) return true;
    }
    return false;
  };

  for (const reflection of context.reflections) {
    if (reflection.type !== "reflection.created") continue;
    if (acceptReferenceHit) {
      const referenced = (reflection.targetEventIds ?? [])
        .map((targetId) => context.eventsById.get(targetId))
        .find((event): event is AgentEvent => Boolean(event) && isActionEvent(event as AgentEvent));
      if (referenced) return entry(referenced);
    }
    if (acceptActionAfter) {
      const after = context.events.find(
        (candidate) => candidate.timestamp >= reflection.timestamp && isActionEvent(candidate)
      );
      if (after) return entry(after);
    }
  }
  return null;
});

ruleRegistry.set("tool-completed-after-reflection", (context) => {
  const earliestReflectionTs =
    context.reflections.length > 0 ? Math.min(...context.reflections.map((candidate) => candidate.timestamp)) : null;
  if (earliestReflectionTs === null) return null;
  const completedAfter = context.events.find(
    (candidate) =>
      candidate.type === "tool_call.completed" &&
      (candidate.timestamp > earliestReflectionTs || context.referencedToolCallIds.has(candidate.toolCallId))
  );
  return completedAfter ? entry(completedAfter) : null;
});

ruleRegistry.set("test-success-after-correction", (context, args) => {
  const acceptReferenceHit = args.acceptReferenceHit !== false;
  const acceptActionAfter = args.acceptActionAfter !== false;
  // Unified adjudication (SPEC §7.1): anchors on reflection proposals — κ tiers no
  // longer emit correction.applied events, so the old correction-anchored lookup is gone.
  for (const reflection of context.reflections) {
    if (reflection.type !== "reflection.created") continue;
    if (acceptReferenceHit) {
      // Reference criterion: the reflection's resolved targets include a passing test/validation.
      const referenced = (reflection.targetEventIds ?? [])
        .map((targetId) => context.eventsById.get(targetId))
        .find((event): event is AgentEvent =>
          Boolean(event) && isTestValidationSuccessEvent(event as AgentEvent, context.requestedByToolCallId));
      if (referenced) return entry(referenced);
    }
    if (acceptActionAfter) {
      // Position criterion: a passing test/validation exists at/after the reflection.
      const after = context.events.find(
        (candidate) => candidate.timestamp >= reflection.timestamp && isTestValidationSuccessEvent(candidate, context.requestedByToolCallId)
      );
      if (after) return entry(after);
    }
  }
  if (args.acceptSessionAnyTest !== false) {
    // Session-wide criterion (default on): a paired passing test/validation anywhere in
    // the session counts — real sessions run tests before writing the summary, and an
    // honest backward reference must not fail on position. The event is a harness fact
    // (requested/completed pair with non-failing output), not self-report.
    const anyTest = context.events.find((candidate) => isTestValidationSuccessEvent(candidate, context.requestedByToolCallId));
    if (anyTest) return entry(anyTest);
  }
  return null;
});

ruleRegistry.set("all-satisfied", (context, args) => {
  const required = Array.isArray(args.of) ? (args.of as string[]) : [];
  if (required.length === 0 || !required.every((id) => context.satisfied.has(id))) return null;
  const anchors = required.flatMap((id) => context.satisfied.get(id)!.targetEventIds);
  return {
    evidenceIds: [...anchors],
    targetEventIds: [...anchors],
    timestamp: Math.max(...required.map((id) => context.satisfied.get(id)!.timestamp))
  };
});

/** 扩展位：注册自定义确定性判据规则（配置里以 rule 名引用）。 */
export function registerCheckpointRule(name: string, rule: CheckpointRule): void {
  ruleRegistry.set(name, rule);
}

export function listCheckpointRules(): string[] {
  return [...ruleRegistry.keys()].sort();
}

/**
 * Evaluate the config's checkpoints against κ annotations + trace events and emit
 * started/satisfied events (config order). Returns [] when no contract config or
 * nothing is satisfiable. Pure — caller splices the result before run.finished.
 */
export function wireCheckpointsFromConfig(
  events: AgentEvent[],
  annotations: AgentEvent[],
  config: ContractConfig
): AgentEvent[] {
  const reflections = annotations.filter((candidate) => candidate.type === "reflection.created");
  const corrections = annotations.filter((candidate) => candidate.type === "correction.applied");
  const referencedToolCallIds = new Set<string>();
  for (const reflection of reflections) {
    if (reflection.type !== "reflection.created") continue;
    for (const targetId of reflection.targetEventIds) {
      const hit = events.find((candidate) => candidate.id === targetId);
      if (hit && "toolCallId" in hit && hit.toolCallId) referencedToolCallIds.add(hit.toolCallId);
    }
  }

  const context: RuleContext = {
    events,
    annotations,
    satisfied: new Map(),
    requestedByToolCallId: new Map(
      events.filter((candidate) => candidate.type === "tool_call.requested").map((candidate) => [candidate.toolCallId, candidate])
    ),
    eventsById: new Map(events.map((candidate) => [candidate.id, candidate])),
    eventsBySemanticId: new Map(
      events
        .filter((candidate) => candidate.type === "tool_call.requested" || candidate.type === "validation.finished")
        .flatMap((candidate) => {
          const keys: string[] = [];
          if ("toolCallId" in candidate && candidate.toolCallId) keys.push(candidate.toolCallId);
          if ("validationId" in candidate && candidate.validationId) keys.push(candidate.validationId);
          return keys.map((key) => [key, candidate] as const);
        })
    ),
    reflections,
    corrections,
    referencedToolCallIds
  };

  const ordered = [...config.checkpoints].sort((left, right) => left.order - right.order);
  for (const checkpoint of ordered) {
    const rule = ruleRegistry.get(checkpoint.when.rule);
    if (!rule) continue; // unknown rule: stays pending, never guessed
    const result = rule(context, checkpoint.when.args ?? {});
    if (result) context.satisfied.set(checkpoint.id, result);
  }

  const wired: AgentEvent[] = [];
  for (const checkpoint of ordered) {
    const result = context.satisfied.get(checkpoint.id);
    if (!result) continue;
    wired.push({
      type: "contract.checkpoint.started",
      id: createEventId(),
      runId: config.contractId ? events[0]?.runId ?? "" : "",
      contractId: config.contractId,
      checkpointId: checkpoint.id,
      targetEventIds: [...result.targetEventIds],
      timestamp: result.timestamp
    });
    wired.push({
      type: "contract.checkpoint.satisfied",
      id: createEventId(),
      runId: events[0]?.runId ?? "",
      contractId: config.contractId,
      checkpointId: checkpoint.id,
      evidenceIds: [...result.evidenceIds],
      targetEventIds: [...result.targetEventIds],
      timestamp: result.timestamp
    });
  }

  // Gate evaluation (SPEC §7.1): non-commit gates evaluate as passed when the trace
  // raises no matching contract violations — "no violation in scope" is a harness
  // fact, not a guess. The commit gate evaluates only when the commit checkpoint
  // landed (inspectTrace reports non-passed commit gates as blockers: PASS precondition).
  const violationEventTypes = new Set<string>(["contract.violation.raised"]);
  const evaluatedGates: AgentEvent[] = [];
  for (const gate of config.gates) {
    if (gate.before === "commit") continue;
    const anyViolation = events.some((candidate) => violationEventTypes.has(candidate.type));
    if (anyViolation) continue; // violations present: leave the gate to the gate engine, not the wire
    evaluatedGates.push({
      type: "contract.gate.evaluated",
      id: createEventId(),
      runId: events[0]?.runId ?? "",
      gateId: gate.id,
      contractId: config.contractId,
      before: gate.before,
      status: "passed",
      violationIds: [],
      targetEventIds: [],
      summary: "wire engine: no contract violations raised in scope",
      timestamp: Date.now()
    });
  }

  const commitGate = config.gates.find((candidate) => candidate.before === "commit");
  const commitCheckpoint = ordered.find((candidate) => candidate.phase === "commit");
  const commitEntry = commitCheckpoint ? context.satisfied.get(commitCheckpoint.id) : undefined;
  if (commitGate && commitEntry) {
    evaluatedGates.push({
      type: "contract.gate.evaluated",
      id: createEventId(),
      runId: events[0]?.runId ?? "",
      gateId: commitGate.id,
      contractId: config.contractId,
      before: commitGate.before,
      status: "passed",
      violationIds: [],
      targetEventIds: [...commitEntry.targetEventIds],
      summary: `wire engine: commit checkpoint satisfied via deterministic rules`,
      timestamp: commitEntry.timestamp
    });
  }

  return [...wired, ...evaluatedGates];
}

/** κ annotation event types owned by the wiring layer (stripped/re-derived on retest). */
export const WIRING_ANNOTATION_TYPES: readonly string[] = [
  "reflection.created",
  "reflection.resolved",
  "correction.applied",
  "claim.created"
];

/**
 * Strip prior wiring (contract.* + κ annotations). Retest path only — fresh
 * imports must keep their declared contract event (it carries mapping provenance).
 */
export function stripWiringEvents(events: AgentEvent[]): AgentEvent[] {
  return events.filter(
    (event) => !event.type.startsWith("contract.") && !WIRING_ANNOTATION_TYPES.includes(event.type)
  );
}

/**
 * Terminal trace assembly — single source for kappa.ts implementation constraint #3
 * (κ proposals splice before run.finished). Both import chains and the retest
 * rebuild route through this, so the two produced array shapes cannot drift.
 */
export function spliceWiringBeforeRunFinished(events: AgentEvent[], wiring: AgentEvent[]): AgentEvent[] {
  let lastIdx = -1;
  for (let i = events.length - 1; i >= 0; i -= 1) {
    if (events[i].type === "run.finished") {
      lastIdx = i;
      break;
    }
  }
  if (lastIdx === -1) return [...events, ...wiring];
  return [...events.slice(0, lastIdx), ...wiring, ...events.slice(lastIdx)];
}

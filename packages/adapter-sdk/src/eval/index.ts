import type { AgentEvent, ContractBoundary } from "@agentwright/core";
import type { ContractConfig } from "../contract-config.js";
import { KAPPA_REFERENCE_KEY_MIN_CHARS } from "../kappa.js";
import { desugarRule } from "./desugar.js";
import { evaluateProgram, type CheckpointOutcome } from "./evaluator.js";
import type { PredCtx, SatisfiedEntry } from "./predicates.js";

/**
 * Trace graph + reference index (EVALUATOR-DESIGN.md §6): the Map-index /
 * adjacency layer that replaces wire.ts RuleContext linear scans, plus the
 * kernel entry point — desugar each checkpoint rule, evaluate in config order,
 * grow the satisfied map so all-satisfied can consult earlier results.
 *
 * Reference resolution replicates kappa.ts buildReferenceIndex /
 * resolveReferences (:262-317) key-for-key — the originals are module-private,
 * so the kernel carries its own copy and golden-master (P3) pins the
 * equivalence. Index keys: toolCallId on requested/completed pairs, path-like
 * strings in tool_call.requested inputs (full path + normalized + basename,
 * backslash-normalized, lowercased), artifact.created paths, and platform id
 * fields — nothing below the KAPPA_REFERENCE_KEY_MIN_CHARS floor is indexed.
 */

export type ReferenceHit = {
  readonly eventId: string;
  readonly index: number;
};

export type ReferenceIndex = {
  readonly keys: ReadonlyMap<string, ReadonlySet<string>>;
  readonly order: ReadonlyMap<string, number>;
};

export type TraceGraph = {
  readonly events: readonly AgentEvent[];
  readonly annotations: readonly AgentEvent[];
  /** κ anchor candidates in κ trace order (§3.1 anchor convention). */
  readonly reflections: readonly AgentEvent[];
  readonly byId: ReadonlyMap<string, AgentEvent>;
  readonly requestedByToolCallId: ReadonlyMap<string, AgentEvent>;
  readonly referenceIndex: ReferenceIndex;
  /** Resolve keys found verbatim in text; hits ordered by trace index. */
  readonly resolve: (text: string) => readonly ReferenceHit[];
};

function isPathLike(value: string): boolean {
  return /[\\/]/.test(value) ||
    /\.(ts|tsx|js|jsx|mjs|cjs|json|md|txt|py|cs|java|go|rs|rb|php|html|css|scss|vue|yaml|yml|toml|lua|sh|ps1|cpp|h|hpp|sql|xml)$/i.test(value);
}

/**
 * Shared path normalization key: backslash-collapsed, lowercased. The ledger
 * extractor (../ledger.ts) consumes this export for its recognition rule — the
 * design pins "shared normalizePathKey, not a copy" (LEDGER-CONTRACT-DESIGN.md
 * v0.5 §2 [R4-M16]).
 */
export function normalizePathKey(value: string): string {
  return value.replace(/\\/g, "/").toLowerCase();
}

function basenameKey(value: string): string {
  const normalized = normalizePathKey(value);
  const lastSlash = Math.max(normalized.lastIndexOf("/"), 0);
  return normalized.slice(lastSlash === 0 && normalized[0] === "/" ? 1 : lastSlash).split("/").pop() ?? normalized;
}

function collectStrings(value: unknown, sink: string[]): void {
  if (typeof value === "string") {
    sink.push(value);
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectStrings(item, sink);
    return;
  }
  if (value && typeof value === "object") {
    for (const item of Object.values(value as Record<string, unknown>)) collectStrings(item, sink);
  }
}

function addKey(keys: Map<string, Set<string>>, key: string, eventId: string): void {
  if (key.length < KAPPA_REFERENCE_KEY_MIN_CHARS) return;
  const existing = keys.get(key);
  if (existing) {
    existing.add(eventId);
    return;
  }
  keys.set(key, new Set([eventId]));
}

/**
 * kappa.ts:262-302 parity: toolCallId keys on requested/completed pairs,
 * path-like strings (full + normalized + basename) from tool_call.requested
 * inputs and artifact paths, and platform id fields assistant text may cite.
 */
export function buildReferenceIndex(events: readonly AgentEvent[]): ReferenceIndex {
  const keys = new Map<string, Set<string>>();
  const order = new Map<string, number>();
  events.forEach((event, eventIndex) => {
    if (!order.has(event.id)) order.set(event.id, eventIndex);
    if (event.type === "tool_call.requested" || event.type === "tool_call.completed") {
      addKey(keys, event.toolCallId, event.id);
      const strings: string[] = [];
      if (event.type === "tool_call.requested") collectStrings(event.input, strings);
      for (const value of strings) {
        if (isPathLike(value)) {
          addKey(keys, value, event.id);
          addKey(keys, normalizePathKey(value), event.id);
          addKey(keys, basenameKey(value), event.id);
        }
      }
      return;
    }
    if (event.type === "artifact.created") {
      addKey(keys, event.path, event.id);
      addKey(keys, normalizePathKey(event.path), event.id);
      addKey(keys, basenameKey(event.path), event.id);
      return;
    }
    const idFields: Array<string | undefined> = [
      event.type === "message.sent" ? event.messageId : undefined,
      event.type === "observation.received" ? event.observationId : undefined,
      event.type === "claim.created" ? event.claimId : undefined,
      event.type === "validation.started" || event.type === "validation.finished" ? event.validationId : undefined,
      event.type === "evidence.created" ? event.evidenceId : undefined,
      event.type === "feedback.received" || event.type === "feedback.triaged" || event.type === "feedback.closed"
        ? event.feedbackId
        : undefined,
      event.type === "reflection.created" || event.type === "reflection.resolved" ? event.reflectionId : undefined,
      event.type === "correction.applied" ? event.correctionId : undefined,
      event.type === "decision.proposed" || event.type === "decision.committed" ? event.decisionId : undefined
    ];
    for (const value of idFields) {
      if (value) addKey(keys, value, event.id);
    }
  });
  return { keys, order };
}

/** kappa.ts:305-317 parity: min trace index per event, hits sorted by trace index. */
export function resolveReferences(text: string, index: ReferenceIndex): ReferenceHit[] {
  const hits = new Map<string, ReferenceHit>();
  for (const [key, eventIds] of index.keys) {
    if (!text.includes(key)) continue;
    for (const eventId of eventIds) {
      const order = index.order.get(eventId);
      if (order === undefined) continue;
      const existing = hits.get(eventId);
      if (!existing || order < existing.index) hits.set(eventId, { eventId, index: order });
    }
  }
  return [...hits.values()].sort((left, right) => left.index - right.index);
}

export function buildTraceGraph(events: readonly AgentEvent[], annotations: readonly AgentEvent[] = []): TraceGraph {
  const referenceIndex = buildReferenceIndex(events);
  return {
    events,
    annotations,
    reflections: annotations.filter((event) => event.type === "reflection.created"),
    byId: new Map(events.map((event) => [event.id, event])),
    requestedByToolCallId: new Map(
      events.filter((event) => event.type === "tool_call.requested").map((event) => [event.toolCallId, event])
    ),
    referenceIndex,
    resolve: (text) => resolveReferences(text, referenceIndex)
  };
}

export type EvaluatedCheckpoint = {
  readonly checkpointId: string;
  readonly rule: string;
  readonly outcome: CheckpointOutcome;
};

/**
 * Kernel entry: desugar + evaluate every checkpoint of the config in `order`,
 * feeding the satisfied map so `all-satisfied` can consult earlier results.
 * Pure — returns outcomes; the caller decides what to splice where (§3.2 rule 3).
 */
export function evaluateContractCheckpoints(
  events: readonly AgentEvent[],
  annotations: readonly AgentEvent[],
  config: ContractConfig
): EvaluatedCheckpoint[] {
  const graph = buildTraceGraph(events, annotations);
  const boundaries: ContractBoundary[] = config.boundaries.map((boundary) => ({
    id: boundary.id,
    kind: boundary.kind,
    deny: boundary.deny,
    severity: boundary.severity
  }));
  const satisfied = new Map<string, SatisfiedEntry>();
  const ordered = [...config.checkpoints].sort((left, right) => left.order - right.order);
  const results: EvaluatedCheckpoint[] = [];
  for (const checkpoint of ordered) {
    const program = desugarRule(checkpoint.when);
    const ctx: PredCtx = { graph, satisfied, boundaries };
    const outcome = evaluateProgram(program, ctx);
    if (outcome.satisfied && outcome.entry) satisfied.set(checkpoint.id, outcome.entry);
    results.push({ checkpointId: checkpoint.id, rule: program.rule, outcome });
  }
  return results;
}

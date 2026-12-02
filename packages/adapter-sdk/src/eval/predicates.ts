import type { AgentEvent, ContractBoundary } from "@agentwright/core";
import { KAPPA_EDIT_TOOL_PATTERN, KAPPA_FAILURE_OUTPUT_PATTERN, KAPPA_TEST_COMMAND_PATTERN } from "../kappa.js";
import type { Sexpr } from "./reader.js";
import type { TraceGraph } from "./index.js";

/**
 * Whitelist predicates (EVALUATOR-DESIGN.md §3.1) for the checkpoint rule trees.
 *
 * Closed world: predicates only read the trace graph handed to them through
 * PredCtx — no IO, no clock, no randomness, no model calls (§3.2 anti-vacuity
 * rules). Every PredImpl is a pure function of (args, env); the evaluator drives
 * recursion, depth capping, and entry assembly, so nothing here terminates or
 * schedules on its own.
 *
 * Result shapes mirror the §3.1 signature table: set expressions ("kind",
 * "within-scope", "test-success") evaluate to "events" in trace order; positional
 * and global scans ("after", "after-strict", "before", "references", "resolves",
 * "references-pair", "session-any", "tool-after-or-referenced") evaluate to "hit"
 * (one event or null);
 * judgments ("exists", "all", "any", "count", "not", "satisfied", "has-targets")
 * evaluate to "bool". Coercion is explicit: toBool accepts every shape, toEvents
 * accepts "events"/"hit" and throws on "bool" (fail-loud, no silent guessing).
 *
 * Anchor convention (§3.1): the first argument of positional predicates names an
 * anchor entity. The reserved ident R (ANCHOR_IDENT) binds to the κ reflection
 * candidate currently under iteration — the evaluator loops candidates in κ trace
 * order, first-hit-wins. Any other ident must resolve to a trace event id via the
 * graph index or evaluation throws.
 *
 * Evidence reporting (§3.3): predicates that resolve a concrete evidence event
 * (positional hits, `count`'s first match) report it via env.noteHit. The
 * evaluator assembles first-hit checkpoint entries from the first event noted
 * during the winning candidate's evaluation — the declared per-rule entry
 * extraction without re-evaluating anything.
 *
 * Boundary semantics (v0, declared): `within-scope` drops events hit by a deny
 * entry — scope denies match event.type exactly, tool denies match the tool name
 * case-insensitively, filesystem denies match artifact paths after
 * backslash-normalization + lowercasing. claim/time/budget denies are not
 * event-filterable in v0 and are ignored here.
 *
 * Equivalence pointers: outputText and isTestValidationSuccessEvent replicate
 * wire.ts:38-56 (module-private there); the `kind` action categories replicate
 * wire.ts isActionEvent (:100-107) except "any-tool", which is a pure type filter
 * (no failure-output check) because §5 row 4 pins rule 4 to wire.ts:134-138 which
 * only inspects type + time/reference. Golden-master (P3) pins all of this.
 */

/** Reserved ident binding to the κ candidate under iteration (§3.1 examples use `R`). */
export const ANCHOR_IDENT = "R";

export type EvalResult =
  | { readonly kind: "bool"; readonly value: boolean }
  | { readonly kind: "events"; readonly value: readonly AgentEvent[] }
  | { readonly kind: "hit"; readonly value: AgentEvent | null };

export type SatisfiedEntry = {
  readonly evidenceIds: readonly string[];
  readonly targetEventIds: readonly string[];
  readonly timestamp: number;
};

export type PredCtx = {
  readonly graph: TraceGraph;
  /** Results of earlier checkpoints in config order; read by `satisfied`. */
  readonly satisfied: ReadonlyMap<string, SatisfiedEntry>;
  /** Contract boundaries backing `within-scope`. */
  readonly boundaries: readonly ContractBoundary[];
};

export type PredEvalEnv = {
  readonly ctx: PredCtx;
  /** κ candidate under iteration; null when the tree is anchor-independent. */
  readonly anchor: AgentEvent | null;
  /** Evaluate a subtree argument (depth-capped by the evaluator). */
  readonly evalChild: (tree: Sexpr) => EvalResult;
  /** Report a concrete evidence event for first-hit entry assembly (§3.3). */
  readonly noteHit: (event: AgentEvent) => void;
};

export type PredImpl = (args: readonly Sexpr[], env: PredEvalEnv) => EvalResult;

function boolResult(value: boolean): EvalResult {
  return { kind: "bool", value };
}

function eventsResult(value: readonly AgentEvent[]): EvalResult {
  return { kind: "events", value };
}

function hitResult(event: AgentEvent | null): EvalResult {
  return { kind: "hit", value: event };
}

function requireArity(args: readonly Sexpr[], name: string, min: number, max: number = min): void {
  if (args.length < min || args.length > max) {
    const expected = min === max ? `${min}` : `${min}..${max}`;
    throw new Error(`predicate "${name}": expected ${expected} argument(s), got ${args.length}`);
  }
}

function atomText(atom: Sexpr, what: string): string {
  if (atom.kind === "ident" || atom.kind === "string") return atom.value;
  throw new Error(`predicate argument error: expected text for ${what}, got ${atom.kind} atom`);
}

function atomNumber(atom: Sexpr, what: string): number {
  if (atom.kind === "number") return atom.value;
  throw new Error(`predicate argument error: expected number for ${what}, got ${atom.kind} atom`);
}

function toBool(result: EvalResult): boolean {
  if (result.kind === "bool") return result.value;
  if (result.kind === "events") return result.value.length > 0;
  return result.value !== null;
}

/** Coerce a subtree result to an event set; boolean results are a type error here. */
function toEvents(result: EvalResult, consumer: string): readonly AgentEvent[] {
  if (result.kind === "events") return result.value;
  if (result.kind === "hit") return result.value ? [result.value] : [];
  throw new Error(`predicate "${consumer}": subtree must denote an event set, got a boolean result`);
}

function resolveAnchor(atom: Sexpr, env: PredEvalEnv): AgentEvent | null {
  const name = atomText(atom, "anchor");
  if (name === ANCHOR_IDENT) return env.anchor;
  const found = env.ctx.graph.byId.get(name);
  if (!found) throw new Error(`predicate anchor "${name}" does not resolve to a trace event`);
  return found;
}

function targetEventIdsOf(event: AgentEvent): readonly string[] {
  return "targetEventIds" in event ? event.targetEventIds : [];
}

/** wire.ts:38-46 parity (module-private there). */
function outputText(output: unknown): string {
  if (typeof output === "string") return output;
  if (output === null || output === undefined) return "";
  try {
    return JSON.stringify(output);
  } catch {
    return String(output);
  }
}

/** wire.ts:48-56 parity (module-private there); kappa patterns imported, not copied. */
function isTestValidationSuccessEvent(
  event: AgentEvent,
  requestedByToolCallId: ReadonlyMap<string, AgentEvent>
): boolean {
  if (event.type === "validation.finished" && event.status === "passed") return true;
  if (event.type !== "tool_call.completed") return false;
  if (KAPPA_FAILURE_OUTPUT_PATTERN.test(outputText(event.output))) return false;
  const requested = requestedByToolCallId.get(event.toolCallId);
  const commandText = requested?.type === "tool_call.requested" ? outputText(requested.input) : "";
  return KAPPA_TEST_COMMAND_PATTERN.test(commandText) || KAPPA_TEST_COMMAND_PATTERN.test(outputText(event.output));
}

function eventMatchesKind(event: AgentEvent, name: string): boolean {
  if (name === "validation") return event.type === "validation.started" || event.type === "validation.finished";
  if (name === "edit-tool") return event.type === "tool_call.completed" && KAPPA_EDIT_TOOL_PATTERN.test(event.tool);
  // Pure type filter, deliberately no failure-output check: EVALUATOR-DESIGN.md §5
  // row 4 pins rule 4 to wire.ts:134-138 which only inspects type + time/reference.
  if (name === "any-tool") return event.type === "tool_call.completed";
  // Compound "type@role" atom (P3 golden-master fix): the bare §5 row-1 sketch
  // `(kind "message.sent" role)` is a UNION of type names under §3.1, which cannot
  // express the old rule-1 role filter (wire.ts:65-71). "message.sent@user" is the
  // faithful encoding: message.sent events whose role equals the suffix.
  if (name.includes("@")) {
    const atIndex = name.indexOf("@");
    return event.type === name.slice(0, atIndex) && event.type === "message.sent" && event.role === name.slice(atIndex + 1);
  }
  return event.type === name;
}

function normalizePathKey(value: string): string {
  return value.replace(/\\/g, "/").toLowerCase();
}

function denyHits(event: AgentEvent, kind: ContractBoundary["kind"], deny: string): boolean {
  if (kind === "scope") return deny === event.type;
  if (kind === "tool") return "tool" in event && deny.toLowerCase() === event.tool.toLowerCase();
  if (kind === "filesystem") {
    const path = event.type === "artifact.created" ? event.path : undefined;
    return path !== undefined && normalizePathKey(path) === normalizePathKey(deny);
  }
  return false; // claim / time / budget denies are not event-filterable in v0
}

function eventInScope(event: AgentEvent, boundaries: readonly ContractBoundary[]): boolean {
  return boundaries.every((boundary) => (boundary.deny ?? []).every((deny) => !denyHits(event, boundary.kind, deny)));
}

function predKind(args: readonly Sexpr[], env: PredEvalEnv): EvalResult {
  if (args.length === 0) throw new Error('predicate "kind": at least one kind name is required');
  const names = args.map((atom) => atomText(atom, "kind name"));
  return eventsResult(env.ctx.graph.events.filter((event) => names.some((name) => eventMatchesKind(event, name))));
}

function predExists(args: readonly Sexpr[], env: PredEvalEnv): EvalResult {
  requireArity(args, "exists", 1);
  return boolResult(toBool(env.evalChild(args[0]!)));
}

/**
 * Shared positional lookup (§3.1 boundary declaration): `after` includes the
 * anchor timestamp (>=, wire.ts:122), `after-strict` is strictly greater
 * (> , wire.ts:137), `before` is strictly less (<, symmetric counterpart, E3).
 * Ties at equal timestamps fall to trace order (find), deterministically.
 */
function positionalHit(
  args: readonly Sexpr[],
  env: PredEvalEnv,
  name: string,
  accepts: (delta: number) => boolean
): EvalResult {
  requireArity(args, name, 2);
  const anchor = resolveAnchor(args[0]!, env);
  if (!anchor) return hitResult(null);
  const set = new Set(toEvents(env.evalChild(args[1]!), name).map((event) => event.id));
  const found = env.ctx.graph.events.find(
    (event) => accepts(event.timestamp - anchor.timestamp) && set.has(event.id)
  );
  if (found) env.noteHit(found);
  return hitResult(found ?? null);
}

function predAfter(args: readonly Sexpr[], env: PredEvalEnv): EvalResult {
  return positionalHit(args, env, "after", (delta) => delta >= 0);
}

function predAfterStrict(args: readonly Sexpr[], env: PredEvalEnv): EvalResult {
  return positionalHit(args, env, "after-strict", (delta) => delta > 0);
}

function predBefore(args: readonly Sexpr[], env: PredEvalEnv): EvalResult {
  return positionalHit(args, env, "before", (delta) => delta < 0);
}

function predWithinScope(args: readonly Sexpr[], env: PredEvalEnv): EvalResult {
  requireArity(args, "within-scope", 1);
  const child = toEvents(env.evalChild(args[0]!), "within-scope");
  return eventsResult(child.filter((event) => eventInScope(event, env.ctx.boundaries)));
}

function predReferences(args: readonly Sexpr[], env: PredEvalEnv): EvalResult {
  requireArity(args, "references", 2);
  const anchor = resolveAnchor(args[0]!, env);
  if (!anchor) return hitResult(null);
  // κ targets are canonical event ids, so resolution goes through the graph id
  // index directly (wire.ts:115-117 parity); textual resolution is `resolves`.
  const set = new Set(toEvents(env.evalChild(args[1]!), "references").map((event) => event.id));
  for (const targetId of targetEventIdsOf(anchor)) {
    const event = env.ctx.graph.byId.get(targetId);
    if (event && set.has(event.id)) {
      env.noteHit(event);
      return hitResult(event);
    }
  }
  return hitResult(null);
}

function predResolves(args: readonly Sexpr[], env: PredEvalEnv): EvalResult {
  requireArity(args, "resolves", 2);
  const text = atomText(args[0]!, "literal string");
  const set = new Set(toEvents(env.evalChild(args[1]!), "resolves").map((event) => event.id));
  for (const hit of env.ctx.graph.resolve(text)) {
    const event = env.ctx.graph.byId.get(hit.eventId);
    if (event && set.has(event.id)) {
      env.noteHit(event);
      return hitResult(event);
    }
  }
  return hitResult(null);
}

function predAll(args: readonly Sexpr[], env: PredEvalEnv): EvalResult {
  requireArity(args, "all", 1, Number.POSITIVE_INFINITY);
  for (const atom of args) {
    if (!toBool(env.evalChild(atom))) return boolResult(false); // short-circuit like wire.ts:178 every()
  }
  return boolResult(true);
}

function predAny(args: readonly Sexpr[], env: PredEvalEnv): EvalResult {
  requireArity(args, "any", 1, Number.POSITIVE_INFINITY);
  for (const atom of args) {
    if (toBool(env.evalChild(atom))) return boolResult(true); // short-circuit keeps first-hit evidence order
  }
  return boolResult(false);
}

function predReferencesPair(args: readonly Sexpr[], env: PredEvalEnv): EvalResult {
  requireArity(args, "references-pair", 1);
  const anchor = resolveAnchor(args[0]!, env);
  if (!anchor) return hitResult(null);
  const toolCallIds = new Set<string>();
  for (const targetId of targetEventIdsOf(anchor)) {
    const event = env.ctx.graph.byId.get(targetId);
    if (event && "toolCallId" in event) toolCallIds.add(event.toolCallId);
  }
  const found = env.ctx.graph.events.find(
    (event) => event.type === "tool_call.completed" && toolCallIds.has(event.toolCallId)
  );
  if (found) env.noteHit(found);
  return hitResult(found ?? null);
}

function predHasTargets(args: readonly Sexpr[], env: PredEvalEnv): EvalResult {
  requireArity(args, "has-targets", 1);
  const anchor = resolveAnchor(args[0]!, env);
  // Non-emptiness only, no resolution (wire.ts:73-78 parity, §5 row 2).
  return boolResult(anchor !== null && targetEventIdsOf(anchor).length > 0);
}

function predTestSuccess(args: readonly Sexpr[], env: PredEvalEnv): EvalResult {
  requireArity(args, "test-success", 0);
  return eventsResult(
    env.ctx.graph.events.filter((event) => isTestValidationSuccessEvent(event, env.ctx.graph.requestedByToolCallId))
  );
}

function predSessionAny(args: readonly Sexpr[], env: PredEvalEnv): EvalResult {
  requireArity(args, "session-any", 1);
  // Child sets keep trace order, so the first member is the trace-first match
  // (wire.ts:170 parity).
  const first = toEvents(env.evalChild(args[0]!), "session-any")[0] ?? null;
  if (first) env.noteHit(first);
  return hitResult(first);
}

/**
 * wire.ts:130-140 line-by-line parity (rule 4; B-collection 2026-12-02). The old
 * rule never looped per anchor: it scanned the trace ONCE against the earliest
 * reflection timestamp and the UNION of every reflection's referenced
 * toolCallIds (built in wireCheckpointsFromConfig@8183bfe:196-203). The §5 row-4
 * per-anchor sketch produced first-hit evidence diffs on 63/192 golden-master
 * samples; this global predicate is the faithful encoding. Anchor-independent:
 * the evaluator's candidate loop returns the first candidate's identical outcome.
 * Deliberately no failure-output filter — :134-138 only inspects type +
 * time/reference.
 */
function predToolAfterOrReferenced(args: readonly Sexpr[], env: PredEvalEnv): EvalResult {
  requireArity(args, "tool-after-or-referenced", 0);
  const reflections = env.ctx.graph.reflections;
  if (reflections.length === 0) return hitResult(null); // wire.ts:132 empty loop -> pending
  // referencedToolCallIds union (wire.ts@8183bfe:196-203 parity): id-resolved
  // targets that carry a truthy toolCallId.
  const referencedToolCallIds = new Set<string>();
  for (const reflection of reflections) {
    for (const targetId of targetEventIdsOf(reflection)) {
      const hit = env.ctx.graph.byId.get(targetId);
      if (hit && "toolCallId" in hit && hit.toolCallId) referencedToolCallIds.add(hit.toolCallId);
    }
  }
  const earliestReflectionTs = Math.min(...reflections.map((candidate) => candidate.timestamp));
  const found = env.ctx.graph.events.find(
    (candidate) =>
      candidate.type === "tool_call.completed" &&
      (candidate.timestamp > earliestReflectionTs || referencedToolCallIds.has(candidate.toolCallId))
  );
  if (found) env.noteHit(found);
  return hitResult(found ?? null);
}

function predCount(args: readonly Sexpr[], env: PredEvalEnv): EvalResult {
  requireArity(args, "count", 2);
  const matches = toEvents(env.evalChild(args[0]!), "count");
  const min = atomNumber(args[1]!, "count min");
  if (matches.length > 0) env.noteHit(matches[0]!); // message-sent entry = matches[0] (§3.3)
  return boolResult(matches.length >= min);
}

function predNot(args: readonly Sexpr[], env: PredEvalEnv): EvalResult {
  requireArity(args, "not", 1);
  const child = env.evalChild(args[0]!);
  if (child.kind === "bool") return boolResult(!child.value);
  const exclude = new Set(toEvents(child, "not").map((event) => event.id));
  return eventsResult(env.ctx.graph.events.filter((event) => !exclude.has(event.id)));
}

function predSatisfied(args: readonly Sexpr[], env: PredEvalEnv): EvalResult {
  requireArity(args, "satisfied", 1);
  const checkpointId = atomText(args[0]!, "checkpoint id");
  return boolResult(env.ctx.satisfied.has(checkpointId));
}

/** All 18 whitelist names, exactly (EVALUATOR-DESIGN.md §3.1). */
export const PREDICATES: ReadonlyMap<string, PredImpl> = new Map<string, PredImpl>([
  ["kind", predKind],
  ["exists", predExists],
  ["after", predAfter],
  ["after-strict", predAfterStrict],
  ["before", predBefore],
  ["within-scope", predWithinScope],
  ["references", predReferences],
  ["resolves", predResolves],
  ["all", predAll],
  ["any", predAny],
  ["references-pair", predReferencesPair],
  ["has-targets", predHasTargets],
  ["test-success", predTestSuccess],
  ["session-any", predSessionAny],
  ["tool-after-or-referenced", predToolAfterOrReferenced],
  ["count", predCount],
  ["not", predNot],
  ["satisfied", predSatisfied]
]);

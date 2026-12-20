import type { AgentEvent } from "@agentwright/core";
import type { DesugaredRule } from "./desugar.js";
import { PREDICATES, ANCHOR_IDENT, type EvalResult, type PredCtx, type PredEvalEnv, type SatisfiedEntry } from "./predicates.js";
import type { Sexpr } from "./reader.js";

/**
 * Recursive tree evaluator (EVALUATOR-DESIGN.md §2/§3): predicates dispatch through
 * the §3.1 whitelist only — an unknown predicate name, a literal atom in evaluation
 * position, or a tree deeper than MAX_TREE_DEPTH throws (fail-loud, §3.2/§9).
 * Pure: same graph + same contract gives the same verdict, and evaluation produces
 * no side effects (§3.2 rule 3) — evidence events are *noted* into a per-evaluation
 * sink that the entry assembler reads; nothing outside the call is touched.
 *
 * Candidate iteration (§3.1 anchor convention): the evaluator tries each κ
 * reflection candidate in κ trace order and stops at the first candidate whose
 * tree passes (first-hit-wins, replicating the wire.ts:112-126 / :147-164 loop
 * shape). Trees with no anchor-dependent predicate produce the same result for
 * every candidate, so the first candidate wins with the identical outcome. With
 * zero candidates the tree is evaluated once with a null anchor, which keeps
 * anchor-independent rules (message-sent, all-satisfied) evaluable and anchor
 * rules (correction-applied, has-targets) pending — the wire.ts empty-loop
 * behavior.
 */
export const MAX_TREE_DEPTH = 8;

export type CheckpointOutcome = {
  readonly satisfied: boolean;
  readonly entry: SatisfiedEntry | null;
};

type HitSink = { first: AgentEvent | null };

function evalAtom(tree: Sexpr, ctx: PredCtx, anchor: AgentEvent | null): EvalResult {
  if (tree.kind === "ident") {
    if (tree.value === ANCHOR_IDENT) {
      return anchor ? { kind: "events", value: [anchor] } : { kind: "events", value: [] };
    }
    const event = ctx.graph.byId.get(tree.value);
    if (!event) throw new Error(`evaluator: ident "${tree.value}" does not resolve to a trace event`);
    return { kind: "events", value: [event] };
  }
  throw new Error(`evaluator: literal ${tree.kind} atom in evaluation position is not evaluable`);
}

function evalNode(tree: Sexpr, ctx: PredCtx, anchor: AgentEvent | null, sink: HitSink, depth: number): EvalResult {
  if (depth > MAX_TREE_DEPTH) {
    throw new Error(`evaluator: tree nesting exceeds MAX_TREE_DEPTH=${MAX_TREE_DEPTH} (§3.2 guaranteed termination)`);
  }
  if (tree.kind !== "list") return evalAtom(tree, ctx, anchor);
  const head = tree.items[0];
  if (!head || head.kind !== "ident") {
    throw new Error("evaluator: list head must be a predicate name ident");
  }
  const impl = PREDICATES.get(head.value);
  if (!impl) {
    throw new Error(`evaluator: unknown predicate "${head.value}" — the whitelist is fixed (EVALUATOR-DESIGN.md §3.1)`);
  }
  const env: PredEvalEnv = {
    ctx,
    anchor,
    evalChild: (child) => evalNode(child, ctx, anchor, sink, depth + 1),
    noteHit: (event) => {
      if (sink.first === null) sink.first = event;
    }
  };
  return impl(tree.items.slice(1), env);
}

/**
 * Evaluate one tree against the graph; exposed for diagnostics and tests. The
 * evidence sink is discarded — use evaluateProgram for checkpoint semantics.
 */
export function evalTree(tree: Sexpr, ctx: PredCtx, anchor: AgentEvent | null = null): EvalResult {
  return evalNode(tree, ctx, anchor, { first: null }, 1);
}

/** Execute a rule's declared entry extraction (§3.3 table) against the winning candidate. */
function assembleEntry(
  assembly: DesugaredRule["entry"],
  ctx: PredCtx,
  anchor: AgentEvent | null,
  firstHit: AgentEvent | null,
  args: Record<string, unknown>
): SatisfiedEntry {
  switch (assembly) {
    case "first-hit": {
      if (!firstHit) {
        throw new Error("evaluator: first-hit entry assembly found no noted hit (internal invariant)");
      }
      return { evidenceIds: [firstHit.id], targetEventIds: [firstHit.id], timestamp: firstHit.timestamp };
    }
    case "anchor-targets": {
      if (!anchor || anchor.type !== "reflection.created") {
        throw new Error("evaluator: anchor-targets entry assembly requires a reflection candidate (internal invariant)");
      }
      return {
        evidenceIds: [...anchor.targetEventIds],
        targetEventIds: [...anchor.targetEventIds],
        timestamp: anchor.timestamp
      };
    }
    case "completion-claim": {
      // Candidate D v2 (criteria-frozen §1.3): the checkpoint's evidence IS the
      // completion declaration — evidenceIds = [reflection.id], targetEventIds =
      // the declaration's resolved strictly-earlier target ids (dedup, first
      // occurrence), timestamp = the declaration's own. The winning anchor is
      // the earliest qualifying declaration (trace-order first-hit via the
      // candidate loop), so the resolution scan here re-derives exactly the set
      // the predicate accepted on that anchor.
      if (!anchor || anchor.type !== "reflection.created") {
        throw new Error("evaluator: completion-claim entry assembly requires a reflection candidate (internal invariant)");
      }
      const resolved: string[] = [];
      for (const targetId of anchor.targetEventIds) {
        const event = ctx.graph.byId.get(targetId);
        if (event && event.timestamp < anchor.timestamp && !resolved.includes(event.id)) {
          resolved.push(event.id);
        }
      }
      if (resolved.length === 0) {
        // Unreachable for a satisfied checkpoint — the predicate required ≥1
        // resolved strictly-earlier target. Guards against silent empty-payload drift.
        throw new Error("evaluator: completion-claim entry assembly found no resolved earlier target (internal invariant)");
      }
      return { evidenceIds: [anchor.id], targetEventIds: resolved, timestamp: anchor.timestamp };
    }
    case "merge-anchors": {
      const required = args.of;
      if (
        !Array.isArray(required) ||
        required.length === 0 ||
        required.some((checkpointId) => typeof checkpointId !== "string")
      ) {
        throw new Error("evaluator: merge-anchors entry assembly requires non-empty args.of (internal invariant)");
      }
      const anchors: string[] = [];
      let timestamp = Number.NEGATIVE_INFINITY;
      for (const checkpointId of required) {
        const satisfied = ctx.satisfied.get(checkpointId);
        if (!satisfied) {
          throw new Error(`evaluator: merge-anchors refers to unsatisfied checkpoint "${checkpointId}" (internal invariant)`);
        }
        anchors.push(...satisfied.targetEventIds);
        timestamp = Math.max(timestamp, satisfied.timestamp);
      }
      return { evidenceIds: [...anchors], targetEventIds: [...anchors], timestamp };
    }
  }
}

/** Coerce an EvalResult to the checkpoint pass/fail decision (§3.1 shape table). */
function isPassed(result: EvalResult): boolean {
  return result.kind === "bool" ? result.value : result.kind === "hit" ? result.value !== null : result.value.length > 0;
}

/**
 * Evaluate one desugared checkpoint rule: iterate κ candidates first-hit-wins,
 * then run the rule's declared §3.3 entry assembly on the winner. If the rule
 * declares a session phase (§3.3, program.fallback), it runs once — only after
 * every candidate missed — mirroring the wire.ts session-wide fallbacks that
 * never short-circuited inside the per-candidate loop (B-collection 2026-12-02).
 */
export function evaluateProgram(program: DesugaredRule, ctx: PredCtx): CheckpointOutcome {
  const candidates = ctx.graph.reflections;
  const attempts: readonly (AgentEvent | null)[] = candidates.length === 0 ? [null] : candidates;
  for (const anchor of attempts) {
    const sink: HitSink = { first: null };
    const result = evalNode(program.tree, ctx, anchor, sink, 1);
    if (isPassed(result)) {
      return { satisfied: true, entry: assembleEntry(program.entry, ctx, anchor, sink.first, program.args) };
    }
  }
  if (program.fallback) {
    const sink: HitSink = { first: null };
    const result = evalNode(program.fallback, ctx, null, sink, 1);
    if (isPassed(result)) {
      return { satisfied: true, entry: assembleEntry(program.entry, ctx, null, sink.first, program.args) };
    }
  }
  return { satisfied: false, entry: null };
}

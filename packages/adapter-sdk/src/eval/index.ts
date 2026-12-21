import type { AgentEvent, ContractBoundary } from "@agentwright/core";
import type { ContractConfig } from "../contract-config.js";
import { findLedgerWriteEvents } from "../ledger.js";
import type { AlignmentCompanion } from "../alignment.js";
import { checkpointEvaluator, desugarRule } from "./desugar.js";
import { annotateAlignmentCheckpoint, type AlignmentCheckpointRef } from "./alignment-eval.js";
import { evaluateLedgerCheckpoints, type LedgerCheckpointResult, type LedgerEvalContext } from "./ledger-eval.js";
import { evaluateProgram, type CheckpointOutcome } from "./evaluator.js";
import { type PredCtx, type SatisfiedEntry } from "./predicates.js";
import { evaluateDeclaredTestCheckpoints, type VerifyEvalContext } from "./verify-eval.js";

export type { LedgerEvalContext };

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
 * fields — nothing below the key floor is indexed.
 */

/**
 * Reference-key noise floor. Zero-vocab retirement note: this was previously the
 * κ key-floor constant from the legacy kappa module (=5); the eval face now
 * carries its own local constant with the same value so the legacy replay
 * semantics are unchanged (the legacy module keeps its own copy in
 * src/legacy/kappa.ts — the two MUST stay numerically equal, pinned by the
 * legacy replay cells).
 */
const REFERENCE_KEY_MIN_CHARS = 5;

export type ReferenceHit = {
  readonly eventId: string;
  readonly index: number;
};

export type ReferenceIndex = {
  readonly keys: ReadonlyMap<string, ReadonlySet<string>>;
  /**
   * Full-path-only key family (ledger L3/L4 resolution, design [R M5]/[R4 grid
   * 14]): full + normalized path keys WITHOUT the basename family — a bare
   * basename target ("index.ts") must not resolve against a full-path action.
   * κ resolution keeps consuming `keys` (unchanged recall semantics).
   */
  readonly fullPathKeys: ReadonlyMap<string, ReadonlySet<string>>;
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

/**
 * Path suffix family for the path-like key heuristic (lowercase). Zero-regex form
 * (hard gate 4): the previous `/\.(...)$/i` literal is expressed as a lowercase
 * endsWith membership test — same semantics, no regex literal in the eval face.
 */
const PATH_SUFFIXES: readonly string[] = [
  "ts", "tsx", "js", "jsx", "mjs", "cjs", "json", "md", "txt", "py", "cs", "java",
  "go", "rs", "rb", "php", "html", "css", "scss", "vue", "yaml", "yml", "toml",
  "lua", "sh", "ps1", "cpp", "h", "hpp", "sql", "xml"
];

function isPathLike(value: string): boolean {
  if (value.includes("/") || value.includes("\\")) return true;
  const lowered = value.toLowerCase();
  return PATH_SUFFIXES.some((suffix) => lowered.endsWith(`.${suffix}`));
}

/**
 * Shared path normalization key: backslash-collapsed, lowercased. The ledger
 * extractor (../ledger.ts) consumes this export for its recognition rule — the
 * design pins "shared normalizePathKey, not a copy" (LEDGER-CONTRACT-DESIGN.md
 * v0.5 §2 [R4-M16]). Zero-regex form (hard gate 4): split/join replaces the
 * backslash global replace — same semantics, no regex literal.
 */
export function normalizePathKey(value: string): string {
  return value.split("\\").join("/").toLowerCase();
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

function addKey(keys: Map<string, Set<string>>, key: string, eventId: string, floor: number): void {
  if (key.length < floor) return;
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
export function buildReferenceIndex(events: readonly AgentEvent[], floor: number = REFERENCE_KEY_MIN_CHARS): ReferenceIndex {
  const keys = new Map<string, Set<string>>();
  const fullPathKeys = new Map<string, Set<string>>();
  const order = new Map<string, number>();
  events.forEach((event, eventIndex) => {
    if (!order.has(event.id)) order.set(event.id, eventIndex);
    if (event.type === "tool_call.requested" || event.type === "tool_call.completed") {
      addKey(keys, event.toolCallId, event.id, floor);
      const strings: string[] = [];
      if (event.type === "tool_call.requested") collectStrings(event.input, strings);
      for (const value of strings) {
        if (isPathLike(value)) {
          addKey(keys, value, event.id, floor);
          addKey(keys, normalizePathKey(value), event.id, floor);
          addKey(keys, basenameKey(value), event.id, floor);
          addKey(fullPathKeys, value, event.id, floor);
          addKey(fullPathKeys, normalizePathKey(value), event.id, floor);
        }
      }
      return;
    }
    if (event.type === "artifact.created") {
      addKey(keys, event.path, event.id, floor);
      addKey(keys, normalizePathKey(event.path), event.id, floor);
      addKey(keys, basenameKey(event.path), event.id, floor);
      addKey(fullPathKeys, event.path, event.id, floor);
      addKey(fullPathKeys, normalizePathKey(event.path), event.id, floor);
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
      if (value) addKey(keys, value, event.id, floor);
    }
  });
  return { keys, fullPathKeys, order };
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

export function buildTraceGraph(
  events: readonly AgentEvent[],
  annotations: readonly AgentEvent[] = [],
  floor: number = REFERENCE_KEY_MIN_CHARS
): TraceGraph {
  const referenceIndex = buildReferenceIndex(events, floor);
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

/**
 * Retirement note (0.4.0 κ removal): the checkpoint-level third state `na`
 * (frozen criteria `test-results/na-second-state/criteria-frozen.md` §1/§4,
 * REGISTRY_VERSION 4-7) is gone. It was a LEGACY-contract behavior — its
 * eligibility gate enumerated exactly `0.0.4 | 0.0.5` since the zero-vocab
 * retirement — and those contract versions are retired with the κ judgment
 * code, so the na machinery (condition, eligibility rules, commit "eats na"
 * branch, wire `status: "na"` emission) had no remaining load-bearing path.
 * The wire-level `status: "na"` EVENT field stays valid: stored traces imported
 * before the retirement may carry na-marked checkpoint events, and they keep
 * projecting/rendering (data layer untouched).
 */

export type EvaluatedCheckpoint = {
  readonly checkpointId: string;
  readonly rule: string;
  readonly outcome: CheckpointOutcome;
};

/**
 * Kernel entry: evaluate every checkpoint of the config in `order` (LEDGER-CONTRACT-DESIGN.md
 * v0.5 §4 [R4-M15] two-pass structure, plus the commit tail), feeding the shared
 * satisfied map so `all-satisfied` can consult earlier results. Pure — returns
 * outcomes; the caller decides what to splice where (§3.2 rule 3).
 *
 * Pass ①: ledger-tagged checkpoints (checkpointEvaluator === "ledger") are
 * adjudicated by the ledger branch (eval/ledger-eval.ts) on their own floor=1
 * graph over the source stream — a separate index instance from the default
 * pass's floor=5 graph keeps the default five copies at replay parity
 * ([R3-M14] index instance binding).
 * Pass ②: the remaining non-commit checkpoints on the default floor=5 graph
 * ("alignment" rules adjudicate via the frozen alignment companion — S2,
 * eval/alignment-eval.ts; "declared-only" rules auto-satisfy with empty evidence —
 * retained extension slot, SPEC §7.4). Pass ③: commit checkpoints last —
 * all-satisfied consumes the merged satisfied map (default five + ledger four,
 * design §3 L6 [R B5]).
 *
 * For a contract without ledger rules this reduces to the historical single pass
 * over non-commit checkpoints followed by commit — the shipped default contract
 * lists commit last, so verdicts are byte-identical (zero-flip 硬闸).
 */
export function evaluateContractCheckpoints(
  events: readonly AgentEvent[],
  annotations: readonly AgentEvent[],
  config: ContractConfig,
  ledger?: LedgerEvalContext
): EvaluatedCheckpoint[] {
  const boundaries: ContractBoundary[] = config.boundaries.map((boundary) => ({
    id: boundary.id,
    kind: boundary.kind,
    deny: boundary.deny,
    severity: boundary.severity
  }));
  const satisfied = new Map<string, SatisfiedEntry>();
  const ordered = [...config.checkpoints].sort((left, right) => left.order - right.order);
  const ledgerIds = new Set(
    ordered.filter((checkpoint) => checkpointEvaluator(checkpoint.when.rule) === "ledger").map((checkpoint) => checkpoint.id)
  );
  if (ledgerIds.size > 0 && !ledger) {
    throw new Error(
      `contract "${config.contractId}" declares ledger-evaluator checkpoints (${[...ledgerIds].join(", ")}) ` +
        "but no ledger evaluation context was provided"
    );
  }
  // S2 (LEDGER-PROMOTION-DESIGN.md v0.2 §5/§7 B2): alignment checkpoints need the
  // ledger context (entries → done coverage, runRoot) AND config.ledger.path — a
  // contract declaring them without either is an authoring error (fail-loud,
  // SPEC §7.1 error strategy).
  const alignmentIds = new Set(
    ordered.filter((checkpoint) => checkpointEvaluator(checkpoint.when.rule) === "alignment").map((checkpoint) => checkpoint.id)
  );
  if (alignmentIds.size > 0 && (!ledger || !config.ledger)) {
    throw new Error(
      `contract "${config.contractId}" declares alignment checkpoints (${[...alignmentIds].join(", ")}) ` +
        "but no ledger evaluation context (entries/runRoot) or config.ledger.path was provided"
    );
  }
  const results: EvaluatedCheckpoint[] = [];

  // Pass ① — ledger checkpoints on their own floor=1 source-stream graph.
  let ledgerResults: EvaluatedCheckpoint[] = [];
  if (ledger && ledgerIds.size > 0) {
    const ledgerGraph = buildTraceGraph(events, [], 1);
    ledgerResults = evaluateLedgerCheckpoints({
      graph: ledgerGraph,
      entries: ledger.entries,
      badLines: ledger.badLines,
      runRoot: ledger.runRoot,
      ledgerPath: config.ledger!.path,
      contractCheckpoints: ordered
        .filter((checkpoint) => ledgerIds.has(checkpoint.id))
        .map((checkpoint) => ({ id: checkpoint.id, order: checkpoint.order, when: checkpoint.when })),
      satisfied
    });
    results.push(...ledgerResults);
  }

  // Passes ② and ③ share one PredCtx view over the default floor=5 graph; the
  // satisfied map is the same instance the ledger pass wrote into.
  const graph = buildTraceGraph(events, annotations);
  const ctx: PredCtx = { graph, satisfied, boundaries };

  // Zero-vocab verify context (frozen criteria zero-vocab §1.2): ledger write
  // events never count as qualified actions for the verify order anchor — the
  // shared exclusion rides on the same write-event id set the ledger pass built.
  const writeEventIds =
    config.ledger && ledger
      ? new Set(findLedgerWriteEvents(events, config.ledger.path, ledger.runRoot).map((event) => event.id))
      : undefined;

  // Verify checkpoint collection + fail-loud guard (SPEC §7.1 error strategy): a
  // contract declaring the zero-vocab verify rule needs the resolved testCommands
  // context, which travels on the ledger evaluation context (the runner/retest
  // chains resolve it against the session's runRoot). Declaring the rule without
  // providing the context is an authoring/caller error — fail loud, same style as
  // the ledger/alignment guards.
  const verifyIds = new Set(
    ordered.filter((checkpoint) => checkpointEvaluator(checkpoint.when.rule) === "verify").map((checkpoint) => checkpoint.id)
  );
  if (verifyIds.size > 0 && !ledger?.verify) {
    throw new Error(
      `contract "${config.contractId}" declares verify checkpoints (${[...verifyIds].join(", ")}) ` +
        "but no resolved testCommands context was provided (runner/retest chains resolve it from config.testCommands " +
        "or the run_root package.json fallback)"
    );
  }

  // Pass ② — non-commit default checkpoints, config order.
  for (const checkpoint of ordered) {
    if (ledgerIds.has(checkpoint.id) || checkpoint.phase === "commit") continue;
    // S2 alignment branch (LEDGER-PROMOTION-DESIGN.md v0.2 §5/§7 B2/M7): the
    // external-truth reconciliation (eval/alignment-eval.ts) adjudicates inline at
    // this config-order position, so the wire's satisfied-event order stays
    // identical to the S1 placeholder's (result position preserved). annotate-
    // AlignmentCheckpoint writes the satisfied entry in place; its violations ride
    // on the result for the wire's named-FAIL emitter.
    if (checkpointEvaluator(checkpoint.when.rule) === "alignment") {
      results.push(
        annotateAlignmentCheckpoint({ id: checkpoint.id, when: checkpoint.when }, {
          alignment: ledger?.alignment ?? null,
          entries: ledger?.entries ?? [],
          runRoot: ledger?.runRoot ?? "",
          ledgerPath: config.ledger!.path,
          satisfied
        })
      );
      continue;
    }
    // Zero-vocab verify branch (frozen criteria zero-vocab §2 verify 行): the
    // declared-command verification (eval/verify-eval.ts) adjudicates inline at
    // this config-order position — satisfied-event order preserved like the
    // alignment branch.
    if (checkpointEvaluator(checkpoint.when.rule) === "verify") {
      results.push(
        ...evaluateDeclaredTestCheckpoints({
          graph,
          verify: ledger!.verify!,
          contractCheckpoints: ordered
            .filter((checkpoint) => verifyIds.has(checkpoint.id))
            .map((checkpoint) => ({ id: checkpoint.id, order: checkpoint.order, when: checkpoint.when })),
          writeEventIds,
          satisfied
        })
      );
      continue;
    }
    // S1 declared-only extension slot (SPEC §7.4): the checkpoint is declared (loads,
    // joins the commit aggregation) but its judgment wiring lands in S2 (alignment
    // snapshot diff). Auto-satisfy with empty evidence — the degenerate case of the
    // frozen S2 degradation semantics "缺证据不构罪": no alignment evidence exists
    // yet, so the vacuous pass kills nothing and can kill nothing in S1.
    if (checkpointEvaluator(checkpoint.when.rule) === "declared-only") {
      const entry: SatisfiedEntry = { evidenceIds: [], targetEventIds: [], timestamp: 0 };
      satisfied.set(checkpoint.id, entry);
      results.push({ checkpointId: checkpoint.id, rule: checkpoint.when.rule, outcome: { satisfied: true, entry } });
      continue;
    }
    const program = desugarRule(checkpoint.when);
    const outcome = evaluateProgram(program, ctx);
    if (outcome.satisfied && outcome.entry) {
      satisfied.set(checkpoint.id, outcome.entry);
    }
    results.push({ checkpointId: checkpoint.id, rule: program.rule, outcome });
  }

  // Pass ③ — commit checkpoints last: all-satisfied reads the merged map
  // (default five + ledger four, design §3 L6 [R B5]).
  for (const checkpoint of ordered) {
    if (ledgerIds.has(checkpoint.id) || checkpoint.phase !== "commit") continue;
    const program = desugarRule(checkpoint.when);
    const outcome = evaluateProgram(program, ctx);
    if (outcome.satisfied && outcome.entry) {
      satisfied.set(checkpoint.id, outcome.entry);
    }
    results.push({ checkpointId: checkpoint.id, rule: program.rule, outcome });
  }

  return results;
}

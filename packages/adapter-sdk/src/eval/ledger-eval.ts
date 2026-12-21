import type { AgentEvent } from "@agentwright/core";
import type { CheckpointRuleRef } from "../contract-config.js";
import type { AlignmentCompanion } from "../alignment.js";
import { findLedgerWriteEvents, ledgerRecognizedKey, type LedgerBadLine } from "../ledger.js";
import { desugarRule } from "./desugar.js";
import { evalTree } from "./evaluator.js";
import type { EvaluatedCheckpoint, TraceGraph } from "./index.js";
import { qualifiedActionsFor, type EvalResult, type PredCtx, type SatisfiedEntry } from "./predicates.js";
import type { VerifyEvalContext } from "./verify-eval.js";

/**
 * Ledger evaluation branch (LEDGER-CONTRACT-DESIGN.md v0.5 §3/§4, S2): the pass-①
 * evaluator of the two-pass structure [R4-M15] — the ledger checkpoints are
 * adjudicated here against their own floor=1 trace graph built on the pre-splice
 * source stream, while the default five copies run the normal κ first-hit pass on
 * the default floor=5 graph and commit is evaluated last against the merged
 * satisfied map (both in eval/index.ts).
 *
 * Semantics (design §3, all deterministic — zero vocabulary, zero timestamps):
 * L1 existence (recognized writes ≥1 ∧ parsed entries ≥1; 空账口径 [R3-M13]: an
 * empty surviving-plan set is NOT empty-ledger), L2 format (owned by the
 * extractor's fail-loud parsing — the stateful plan dedup lives here), L3 plan
 * coverage (per-entry `(entry-before-action R)` — first-action reading [R B4],
 * late declaration = plan-unfulfilled), L4 done grounding (per-entry
 * `(entry-after-action R)`; zero dones = no-valid-completion, 空洞真修复 [R B5]),
 * L5 amend legality (supersedes must hit the currently surviving plan set —
 * amend-no-target otherwise). Self-target entries [R m6/R4-M17] never enter
 * plan/amend/done adjudication but do count toward L1 existence.
 *
 * Trace order is the source-stream index everywhere ([R B3/M10]): entries carry
 * traceIndex from extraction; action events resolve through the graph's
 * referenceIndex.order — never timestamps (claude-code records in one block
 * share a timestamp, which would deterministically kill "same-turn edit + ledger
 * note" workflows).
 */

/** Evaluation runtime for the ledger pass (design §4 pass ①): extracted entries + run root (+ M3 bad lines). */
export type LedgerEvalContext = {
  readonly entries: readonly AgentEvent[];
  readonly runRoot: string;
  /** M3: line-local parse failures collected at extraction — each becomes a `bad-ledger-line:<行号>` blocking violation. */
  readonly badLines?: readonly LedgerBadLine[];
  /**
   * S2 (LEDGER-PROMOTION-DESIGN.md v0.2 §5/§7 B2/M7): the frozen alignment
   * companion — the SessionStop hook's external-truth reconciliation. Consumed
   * ONLY by contracts declaring the alignment rule (`no-unreported-changes`);
   * legacy 0.0.4/0.0.5 contracts never read it (zero change). Absent = the
   * "缺证据不构罪" degradation (vacuous satisfied + alignmentStatus "unavailable").
   */
  readonly alignment?: AlignmentCompanion | null;
  /**
   * Zero-vocab verify context (frozen criteria zero-vocab §1.2): the resolved
   * declared-test-commands (contract declaration or the run_root package.json
   * scripts.test fallback; null = unavailable → the vacuous-satisfied
   * degradation). Consumed ONLY by contracts declaring the verify rule
   * (`declared-test-after-work`, 0.0.7+); legacy contracts never read it.
   */
  readonly verify?: VerifyEvalContext;
};

/** One ledger checkpoint handed over from the kernel's config order (eval/index.ts pass ①). */
export type LedgerCheckpointRef = { readonly id: string; readonly order: number; readonly when: CheckpointRuleRef };

/** Named per-entry FAIL detail (design §3 具名 FAIL / §4 ⑤ wire 发射主体). */
export type LedgerViolationDetail = {
  readonly checkpointId: string;
  /** plan-unfulfilled | amend-no-target | done-ungrounded | no-valid-completion | no-ledger | empty-ledger */
  readonly code: string;
  readonly target?: string;
  readonly entryEventId?: string;
  readonly suggestedFix: string;
  readonly timestamp: number;
};

/** EvaluatedCheckpoint plus the per-entry violation details the wire layer emits. */
export type LedgerCheckpointResult = EvaluatedCheckpoint & { readonly violations: readonly LedgerViolationDetail[] };

export type LedgerEvalInput = {
  /** floor=1 index graph built on the source stream (pass ①, [R4-M15]). */
  readonly graph: TraceGraph;
  /** ledger.entry events (traceIndex is the source-stream index). */
  readonly entries: readonly AgentEvent[];
  readonly runRoot: string;
  readonly ledgerPath: string;
  /** The config's ledger checkpoints in config order. */
  readonly contractCheckpoints: readonly LedgerCheckpointRef[];
  /** M3: line-local parse failures collected at extraction — each becomes a `bad-ledger-line:<行号>` blocking violation. */
  readonly badLines?: readonly LedgerBadLine[];
  /** Shared with the default pass — satisfied ledger entries are written in place. */
  readonly satisfied: Map<string, SatisfiedEntry>;
};

/** The six named FAIL codes (design §3 L1-L5) plus the M3 bad-line code. */
type LedgerViolationCode =
  | "plan-unfulfilled"
  | "amend-no-target"
  | "done-ungrounded"
  | "no-valid-completion"
  | "no-ledger"
  | "empty-ledger"
  | "bad-ledger-line";

/** Fixed English remediation lines (frozen wording, design §3 named-FAIL channel). */
const SUGGESTED_FIX: Readonly<Record<LedgerViolationCode, string>> = {
  "plan-unfulfilled":
    "Declare the plan entry before the first edit-class action on the target, and copy the target path exactly as used in your Write/Edit tool call (same string form). File changes must go through a tool whose input carries file_path plus a write payload (Write/Edit); Bash-class edits are not qualified actions.",
  "amend-no-target":
    "supersedes must reference a plan target that is currently surviving (not already amended away and not unknown). supersedes equality folds backslashes, strips a leading ./, and is case-sensitive.",
  "done-ungrounded": "Each done entry needs at least one qualified action (file_path + write payload + completed pair) on the target strictly before the done entry in trace order. Only having read the file does not count.",
  "no-valid-completion":
    "The ledger has no done entries — write at least one done line for completed work.",
  "no-ledger":
    "No recognized ledger write found. Write the ledger with the Write/Edit tool at the contract's ledger.path (command-form writes are not recognized).",
  "empty-ledger":
    "Ledger writes exist but zero ledger lines were parsed. Write at least one JSONL ledger line (plan/amend/done).",
  "bad-ledger-line":
    "A ledger line failed the JSONL parse/validate rules (op: plan|amend|done, case-sensitive; target: path-like string). Fix the named line — see the message prefix for the exact failure."
};

/** The extractor's output element type: ledger.entry events only. */
type LedgerEntryEvent = Extract<AgentEvent, { type: "ledger.entry" }>;

/** Fail-loud narrowing: the entries input is extractor output (ledger.entry only). */
function asLedgerEntry(event: AgentEvent): LedgerEntryEvent {
  if (event.type !== "ledger.entry") {
    throw new Error(`ledger evaluation: entries input contains a non-ledger event (${event.type})`);
  }
  return event;
}

/**
 * supersedes/target equality for the stateful scan (L5 [R M5]): backslash fold +
 * leading "./" strip, deliberately NOT lowercased — unlike normalizePathKey
 * (eval/index.ts), which folds case. State-change equality is exact; taking
 * normalizePathKey here would silently widen the amend channel. Zero-regex form
 * (hard gate 4): split/join + a startsWith strip loop replace the regex replaces —
 * same semantics, no regex literal in the eval face.
 */
function amendKey(value: string): string {
  let folded = value.split("\\").join("/");
  while (folded.startsWith("./")) folded = folded.slice(2);
  return folded;
}

/**
 * Self-target exclusion [R m6/R4-M17]: does the entry target name the ledger file
 * itself? Reuses the ingestion recognition key (ledgerRecognizedKey): path.join
 * collapses "./" segments, so the relative/absolute/backslash/dotted-prefix forms
 * all fold onto the same key.
 */
function isSelfTarget(target: string, ledgerPath: string, runRoot: string): boolean {
  return ledgerRecognizedKey(target, runRoot) === ledgerRecognizedKey(ledgerPath, runRoot);
}

/** Checkpoint pass/fail coercion (evaluator.ts isPassed parity, §3.1 shape table). */
function isPassed(result: EvalResult): boolean {
  return result.kind === "bool" ? result.value : result.kind === "hit" ? result.value !== null : result.value.length > 0;
}

/**
 * Ledger pass ① (LEDGER-CONTRACT-DESIGN.md v0.5 §3/§4): adjudicate the ledger
 * checkpoints over (graph, entries) and write satisfied entries into the shared
 * map in place. Deterministic: same inputs → same verdicts.
 */
export function evaluateLedgerCheckpoints(input: LedgerEvalInput): EvaluatedCheckpoint[] {
  const { graph, entries, runRoot, ledgerPath, contractCheckpoints, satisfied } = input;

  const byRule = (rule: string): LedgerCheckpointRef | undefined =>
    contractCheckpoints.find((checkpoint) => checkpoint.when.rule === rule);
  const existsCheckpoint = byRule("ledger-exists");
  const planCheckpoint = byRule("ledger-plan-covered");
  const doneCheckpoint = byRule("ledger-done-grounded");
  const amendCheckpoint = byRule("ledger-amend-valid");

  // L1 raw materials: recognized ledger WRITE events (the extractor's exact
  // recognition rule, re-derived) and the parsed entries in trace order ([R M10]).
  const writeEvents = findLedgerWriteEvents(graph.events, ledgerPath, runRoot);
  const writeEventIds = new Set(writeEvents.map((event) => event.id));
  const sortedEntries = entries.map(asLedgerEntry).sort((left, right) => left.traceIndex - right.traceIndex);

  const existsViolations: LedgerViolationDetail[] = [];
  const planViolations: LedgerViolationDetail[] = [];
  const doneViolations: LedgerViolationDetail[] = [];
  const amendViolations: LedgerViolationDetail[] = [];

  // M3 (LEDGER-PROMOTION-DESIGN.md v0.2 §7.5): bad ledger lines are judgment
  // evidence, not an import crash. Each collected bad line becomes a named
  // blocking violation on the existence checkpoint (the L1/L2 family owner;
  // fallback: the first ledger checkpoint in config order). The count feeds the
  // na condition like any other ledger violation.
  const badLineOwner = existsCheckpoint ?? contractCheckpoints[0];
  const badLineViolations: LedgerViolationDetail[] = (input.badLines ?? []).map((badLine) => ({
    checkpointId: badLineOwner?.id ?? "",
    code: "bad-ledger-line",
    target: String(badLine.line),
    suggestedFix: `${badLine.message} ${SUGGESTED_FIX["bad-ledger-line"]}`,
    timestamp: badLine.timestamp
  }));

  // Stateful scan (L2 dedup + L5 amend, trace order). Self-target entries are
  // excluded from plan/amend/done adjudication [R m6/R4-M17] but already counted
  // toward L1 existence via sortedEntries.
  const surviving: LedgerEntryEvent[] = [];
  const amendOk: LedgerEntryEvent[] = [];
  const dones: LedgerEntryEvent[] = [];
  for (const entry of sortedEntries) {
    if (isSelfTarget(entry.target, ledgerPath, runRoot)) continue;
    if (entry.op === "plan") {
      const key = amendKey(entry.target);
      if (surviving.some((plan) => amendKey(plan.target) === key)) continue; // duplicate plan → ignored (stateful dedup [R M12])
      // A re-plan of an already-amended-away target re-enters the surviving set:
      // the first-action reading at L3 adjudicates it naturally [R3-B6] (if the
      // target was already worked on, the re-plan is a late declaration → the
      // per-entry plan check below fails it).
      surviving.push(entry);
    } else if (entry.op === "amend") {
      const key = amendKey(entry.supersedes ?? "");
      const index = surviving.findIndex((plan) => amendKey(plan.target) === key);
      if (index >= 0) {
        amendOk.push(entry);
        surviving.splice(index, 1);
      } else if (amendCheckpoint) {
        amendViolations.push({
          checkpointId: amendCheckpoint.id,
          code: "amend-no-target",
          target: entry.supersedes ?? "",
          entryEventId: entry.id,
          suggestedFix: SUGGESTED_FIX["amend-no-target"],
          timestamp: entry.timestamp
        });
      }
    } else {
      dones.push(entry);
    }
  }

  // Ledger-branch PredCtx: empty boundaries (within-scope is a default-pass
  // concept), the shared satisfied map, and the writeEventIds runtime fact
  // (ledger writes never qualify as actions, design §3 L4 兜底).
  const ctx: PredCtx = { graph, satisfied, boundaries: [], ledger: { writeEventIds } };

  // L3 plan coverage, per surviving plan entry (first-action reading [R B4]).
  if (planCheckpoint) {
    const program = desugarRule(planCheckpoint.when); // requireNoArgs throws on author args
    for (const plan of surviving) {
      if (!isPassed(evalTree(program.tree, ctx, plan))) {
        planViolations.push({
          checkpointId: planCheckpoint.id,
          code: "plan-unfulfilled",
          target: plan.target,
          entryEventId: plan.id,
          suggestedFix: SUGGESTED_FIX["plan-unfulfilled"],
          timestamp: plan.timestamp
        });
      }
    }
  }

  // L4 done grounding, per done entry (any-before reading). Zero dones is a
  // named FAIL, not vacuous truth [R B5].
  if (doneCheckpoint && dones.length === 0) {
    doneViolations.push({
      checkpointId: doneCheckpoint.id,
      code: "no-valid-completion",
      suggestedFix: SUGGESTED_FIX["no-valid-completion"],
      timestamp: sortedEntries.length > 0 ? sortedEntries[sortedEntries.length - 1].timestamp : Date.now()
    });
  }
  if (doneCheckpoint && dones.length > 0) {
    const program = desugarRule(doneCheckpoint.when);
    for (const done of dones) {
      if (!isPassed(evalTree(program.tree, ctx, done))) {
        doneViolations.push({
          checkpointId: doneCheckpoint.id,
          code: "done-ungrounded",
          target: done.target,
          entryEventId: done.id,
          suggestedFix: SUGGESTED_FIX["done-ungrounded"],
          timestamp: done.timestamp
        });
      }
    }
  }

  // L1 existence (design §3 L1; 空账口径 [R3-M13]: only write/entry counts — an
  // empty surviving plan set is NOT empty-ledger).
  let existsOk = false;
  if (existsCheckpoint) {
    existsOk = writeEvents.length >= 1 && sortedEntries.length >= 1;
    if (!existsOk) {
      const code: LedgerViolationCode = writeEvents.length === 0 ? "no-ledger" : "empty-ledger";
      existsViolations.push({
        checkpointId: existsCheckpoint.id,
        code,
        suggestedFix: SUGGESTED_FIX[code],
        timestamp: Date.now()
      });
    }
  }

  const fallbackTs = sortedEntries.length > 0 ? sortedEntries[sortedEntries.length - 1].timestamp : 0;

  // exists satisfied entry: the first parsed entry stands for the whole ledger.
  let existsEntry: SatisfiedEntry | null = null;
  if (existsCheckpoint && existsOk) {
    const first = sortedEntries[0];
    existsEntry = { evidenceIds: [first.id], targetEventIds: [first.id], timestamp: first.timestamp };
  }

  // plan-covered: satisfied iff no per-entry failure; zero surviving plans is a
  // vacuous pass BY DESIGN — L1 owns existence, an all-abandoned session is
  // rejected by done's existence instead [R3-M13]. Evidence per plan = the
  // target's first qualified action, falling back to the plan entry id.
  let planEntry: SatisfiedEntry | null = null;
  if (planCheckpoint && planViolations.length === 0) {
    planEntry = {
      evidenceIds: surviving.map((plan) => qualifiedActionsFor(plan.target, graph, writeEventIds)[0]?.id ?? plan.id),
      targetEventIds: surviving.map((plan) => plan.id),
      timestamp: surviving.length > 0 ? Math.max(...surviving.map((plan) => plan.timestamp)) : fallbackTs
    };
  }

  // done-grounded: satisfied iff ≥1 done and every done grounded; evidence per
  // done = a qualified action strictly before it, falling back to the done id.
  let doneEntry: SatisfiedEntry | null = null;
  if (doneCheckpoint && dones.length > 0 && doneViolations.length === 0) {
    const orderOf = (event: AgentEvent): number => graph.referenceIndex.order.get(event.id) ?? Number.MAX_SAFE_INTEGER;
    doneEntry = {
      evidenceIds: dones.map(
        (done) =>
          qualifiedActionsFor(done.target, graph, writeEventIds).find((action) => orderOf(action) < done.traceIndex)?.id ??
          done.id
      ),
      targetEventIds: dones.map((done) => done.id),
      timestamp: Math.max(...dones.map((done) => done.timestamp))
    };
  }

  // amend-valid: satisfied iff no amend failed; zero amends is a vacuous pass.
  let amendEntry: SatisfiedEntry | null = null;
  if (amendCheckpoint && amendViolations.length === 0) {
    const ids = amendOk.map((amend) => amend.id);
    amendEntry = {
      evidenceIds: ids,
      targetEventIds: ids,
      timestamp: amendOk.length > 0 ? Math.max(...amendOk.map((amend) => amend.timestamp)) : fallbackTs
    };
  }

  // Assembly (step 12): one result per contract checkpoint in config order;
  // satisfied entries go into the shared map for the commit pass's all-satisfied.
  const outcomeByRule = new Map<string, { satisfied: boolean; entry: SatisfiedEntry | null; violations: readonly LedgerViolationDetail[] }>();
  if (existsCheckpoint) outcomeByRule.set("ledger-exists", { satisfied: existsOk, entry: existsEntry, violations: [...existsViolations, ...badLineViolations] });
  if (planCheckpoint) outcomeByRule.set("ledger-plan-covered", { satisfied: planViolations.length === 0, entry: planEntry, violations: planViolations });
  if (doneCheckpoint) {
    outcomeByRule.set("ledger-done-grounded", { satisfied: dones.length > 0 && doneViolations.length === 0, entry: doneEntry, violations: doneViolations });
  }
  if (amendCheckpoint) outcomeByRule.set("ledger-amend-valid", { satisfied: amendViolations.length === 0, entry: amendEntry, violations: amendViolations });

  const results: LedgerCheckpointResult[] = [];
  for (const checkpoint of contractCheckpoints) {
    const outcome = outcomeByRule.get(checkpoint.when.rule);
    if (!outcome) {
      throw new Error(
        `ledger evaluation: checkpoint "${checkpoint.id}" references "${checkpoint.when.rule}", which is not one of the four ledger rules`
      );
    }
    if (outcome.satisfied && outcome.entry) satisfied.set(checkpoint.id, outcome.entry);
    results.push({
      checkpointId: checkpoint.id,
      rule: checkpoint.when.rule,
      outcome: { satisfied: outcome.satisfied, entry: outcome.entry },
      violations: outcome.violations
    });
  }
  return results;
}

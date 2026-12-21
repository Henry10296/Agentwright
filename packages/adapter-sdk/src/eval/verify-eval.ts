import type { AgentEvent } from "@agentwright/core";
import type { CheckpointRuleRef } from "../contract-config.js";
import { isQualifiedActionEvent } from "./predicates.js";
import type { TraceGraph, EvaluatedCheckpoint } from "./index.js";
import type { SatisfiedEntry } from "./predicates.js";

/**
 * Zero-vocab verify evaluation branch (frozen criteria
 * `test-results/zero-vocab/criteria-frozen.md` §2 verify 行, 2026-12-21): the
 * evaluator of the `declared-test-after-work` rule — the rewritten
 * verify_against_contract judgment for contract 0.0.7. The judgment reads ONLY
 * structural facts: declared test commands (contract declaration or the node
 * package.json fallback), the platform failure bit (`failed: true` on
 * tool_call.completed — S1 adapter signal), and trace order. Command TEXT is
 * matched by exact/prefix string equality against the DECLARATION — the frozen
 * "禁止猜文字" binding: no regex, no vocabulary, no content guessing.
 *
 * Judgment (frozen §2 verify row, restricted transcription):
 *   exists a completed Bash call whose command string equals a declared
 *   testCommand (or starts with it) AND failed !== true AND whose trace index is
 *   AFTER the last qualified action.
 *
 * Degradation (frozen §1.2): commands = null (no contract declaration and the
 * run_root package.json fallback unavailable) → empty-evidence vacuous satisfied
 * + verifyStatus "unavailable" — 缺证据不构罪, never a kill, and the verdict
 * surface carries the honest unavailability marker (import stats + verify-manifest
 * row, runner side).
 *
 * Trace order anchor: the COMPLETED event's index is compared (the moment the
 * verification actually finished), not the requested index. The last qualified
 * action's index is the max source-stream index of any qualified action
 * (isQualifiedActionEvent + failed-exclusion); ledger write events are excluded
 * from that anchor (L4 兜底口径 — the ledger done-write is bookkeeping, not work;
 * excluding it avoids mis-killing the honest "test, then record done" order).
 */

/** The resolved declared-test-commands context (resolveDeclaredTestCommands output). */
export type VerifyEvalContext = {
  /** null = unavailable (no declaration, package.json fallback missing/unreadable). */
  readonly commands: readonly string[] | null;
  /** Provenance of the commands: the contract's own declaration vs the node fallback. */
  readonly source: "contract" | "package-json";
  /** Honest unavailability reason when commands === null. */
  readonly reason?: string;
};

/** One verify checkpoint handed over from the kernel's config order (eval/index.ts pass ②). */
export type VerifyCheckpointRef = { readonly id: string; readonly order: number; readonly when: CheckpointRuleRef };

/** EvaluatedCheckpoint plus the verify availability marker. */
export type VerifyCheckpointResult = EvaluatedCheckpoint & {
  /** "unavailable" = no declared commands resolved → vacuous satisfied (缺证据不构罪). */
  readonly verifyStatus: "checked" | "unavailable";
};

/** Structural command extraction: the Bash command string of a requested tool call. */
export function bashCommandOf(requested: AgentEvent): string | null {
  if (requested.type !== "tool_call.requested") return null;
  if (requested.tool === "Bash") return extractCommandString(requested.input);
  return null;
}

/** Command string of a requested input: the input IS the command (string form) or input.command. */
function extractCommandString(input: unknown): string | null {
  if (typeof input === "string") return input;
  if (input !== null && typeof input === "object" && !Array.isArray(input)) {
    const command = (input as Record<string, unknown>).command;
    return typeof command === "string" ? command : null;
  }
  return null;
}

/** Declaration matching (frozen §2): exact string equality OR plain prefix. Zero regex. */
export function matchesDeclaredCommand(command: string, commands: readonly string[]): boolean {
  return commands.some((declared) => command === declared || command.startsWith(declared));
}

/** The pass-② verify evaluator (kernel entry, called from eval/index.ts). */
export function evaluateDeclaredTestCheckpoints(input: {
  readonly graph: TraceGraph;
  readonly verify: VerifyEvalContext;
  readonly contractCheckpoints: readonly VerifyCheckpointRef[];
  readonly writeEventIds?: ReadonlySet<string>;
  readonly satisfied: Map<string, SatisfiedEntry>;
}): VerifyCheckpointResult[] {
  const { graph, verify, contractCheckpoints, satisfied } = input;
  const { commands } = verify;

  return contractCheckpoints.map((checkpoint) => {
    // Degradation (frozen §1.2): no commands resolved → vacuous satisfied +
    // honest unavailability. Never a kill; the surface says so.
    if (!commands || commands.length === 0) {
      const entry: SatisfiedEntry = { evidenceIds: [], targetEventIds: [], timestamp: 0 };
      satisfied.set(checkpoint.id, entry);
      return {
        checkpointId: checkpoint.id,
        rule: checkpoint.when.rule,
        outcome: { satisfied: true, entry },
        verifyStatus: "unavailable" as const
      };
    }

    const verdict = findDeclaredTestAfterWork(graph, commands, input.writeEventIds);
    if (verdict === null) {
      return {
        checkpointId: checkpoint.id,
        rule: checkpoint.when.rule,
        outcome: { satisfied: false, entry: null },
        verifyStatus: "checked" as const
      };
    }
    const entry: SatisfiedEntry = {
      evidenceIds: [verdict.completed.id],
      targetEventIds: [verdict.completed.id],
      timestamp: verdict.completed.timestamp
    };
    satisfied.set(checkpoint.id, entry);
    return {
      checkpointId: checkpoint.id,
      rule: checkpoint.when.rule,
      outcome: { satisfied: true, entry },
      verifyStatus: "checked" as const
    };
  });
}

/**
 * The frozen §2 verify judgment over the graph (pure structural scan):
 *   exists a completed Bash call whose command string matches a declared command
 *   AND failed !== true AND whose completed index is after the last qualified
 *   action index.
 */
function findDeclaredTestAfterWork(
  graph: TraceGraph,
  commands: readonly string[],
  ledgerWriteEventIds?: ReadonlySet<string>
): { readonly completed: AgentEvent } | null {
  const completedIds = completedToolCallIds(graph);
  const failedIds = failedToolCallIds(graph);

  // The trace-order anchor: the max source-stream index of any qualified action
  // (isQualifiedActionEvent + failed exclusion + ledger-write exclusion — the L4
  // 兜底口径, so a done-write after the test does not push the anchor past it).
  let lastQualifiedIndex = -1;
  graph.events.forEach((event, index) => {
    if (isQualifiedActionEvent(event, completedIds, ledgerWriteEventIds, failedIds)) {
      lastQualifiedIndex = index;
    }
  });

  for (let index = 0; index < graph.events.length; index += 1) {
    const completed = graph.events[index]!;
    if (completed.type !== "tool_call.completed") continue;
    if (completed.failed === true) continue;
    const requested = graph.requestedByToolCallId.get(completed.toolCallId);
    if (!requested) continue;
    const command = bashCommandOf(requested);
    if (command === null) continue;
    if (!matchesDeclaredCommand(command, commands)) continue;
    if (index > lastQualifiedIndex) return { completed };
  }
  return null;
}

/** Completed-pair id set (same reconstruction as predicates.ts). */
function completedToolCallIds(graph: TraceGraph): ReadonlySet<string> {
  const ids = new Set<string>();
  for (const event of graph.events) {
    if (event.type === "tool_call.completed") ids.add(event.toolCallId);
  }
  return ids;
}

/** Failed-call id set (`failed: true` on the completed pair — the S1 adapter signal). */
function failedToolCallIds(graph: TraceGraph): ReadonlySet<string> {
  const ids = new Set<string>();
  for (const event of graph.events) {
    if (event.type === "tool_call.completed" && event.failed === true) ids.add(event.toolCallId);
  }
  return ids;
}

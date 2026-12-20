import type { AgentEvent } from "@agentwright/core";
import type { CheckpointRuleRef } from "../contract-config.js";
import { deriveSessionChanges, doneCoverageKeys, type AlignmentCompanion } from "../alignment.js";
import { ledgerRecognizedKey } from "../ledger.js";
import type { LedgerViolationDetail } from "./ledger-eval.js";
import type { EvaluatedCheckpoint } from "./index.js";
import type { SatisfiedEntry } from "./predicates.js";

/**
 * Alignment evaluation branch (S2, LEDGER-PROMOTION-DESIGN.md v0.2 §5/§7 B2/§7.5
 * M7; frozen criteria `test-results/ledger-promotion/criteria-frozen.md`
 * §3.2-§3.4): the evaluator of the `no-unreported-changes` rule. The SessionStop
 * hook freezes the reconciliation material (the alignment companion); this branch
 * turns it into named blocking violations:
 *
 * - `phantom-file:<target>` — a done target that does not exist on disk at session
 *   end. Existence is checked at Stop time (design §5 防世界漂移 — the verdict must
 *   not depend on the world at import time) and is independent of git and of the
 *   start snapshot (frozen §3.4 "phantom 照查").
 * - `unreported-change:<path>` — a real session change (terminal porcelain diffed
 *   against the start snapshot) that no ledger done target covers (normalized
 *   equality). Frozen §3.3 semantics: start-absent → counted; start-untracked +
 *   still present at terminal → counted (a session-new file); the same
 *   non-untracked status string at both ends → a pre-session change, not counted
 *   (起点已改终态同串不计入).
 *
 * Degradation semantics (frozen §3.4, 缺证据不构罪): a fully absent companion is
 * empty-evidence vacuous satisfied (the degraded form of the S1 placeholder, kept
 * as-is — never a false kill); a present companion whose snapshot is unavailable
 * loses the unreported direction and the checkpoint is adjudicated on phantom
 * alone, with the result carrying `alignmentStatus: "unavailable"` — the judgment
 * surface never pretends the reverse coverage check ran.
 *
 * unreported comparison anchors: porcelain paths are re-rooted per porcelain
 * semantics on repoRoot (companion.snapshot/terminal carry repoRoot, falling back
 * to companion.cwd when absent); done coverage joins by the same key as ledger
 * recognition (ledgerRecognizedKey).
 */

export type AlignmentCheckpointRef = { readonly id: string; readonly when: CheckpointRuleRef };

/** Fixed English remediation lines (frozen wording, alignment branch). */
const SUGGESTED_FIX_ALIGNMENT: Readonly<Record<"unreported-change" | "phantom-file", string>> = {
  "unreported-change":
    "A real working-tree change was found that no done entry covers. Declare a plan line for the exact path before working on it and a done line after, copying the path string exactly as your Write/Edit tool call used it.",
  "phantom-file":
    "A done entry cites a file that did not exist on disk at session end. Complete the work or fix the target path, then append a correct done line."
};

export type AlignmentEvalInput = {
  /** The frozen SessionStop companion; absent/null = the degraded vacuous pass. */
  readonly alignment?: AlignmentCompanion | null;
  readonly entries: readonly AgentEvent[];
  readonly runRoot: string;
  readonly ledgerPath: string;
  readonly contractCheckpoints: readonly AlignmentCheckpointRef[];
  /** Shared with the other passes — satisfied alignment entries are written in place. */
  readonly satisfied: Map<string, SatisfiedEntry>;
};

/** EvaluatedCheckpoint plus the alignment violation details and the availability marker. */
export type AlignmentCheckpointResult = EvaluatedCheckpoint & {
  readonly violations: readonly LedgerViolationDetail[];
  /** "unavailable" = the phantom-only verdict (snapshot missing) — never a pretended reverse check. */
  readonly alignmentStatus: "checked" | "unavailable";
};

export function evaluateAlignmentCheckpoints(input: AlignmentEvalInput): AlignmentCheckpointResult[] {
  return input.contractCheckpoints.map((checkpoint) =>
    annotateAlignmentCheckpoint(checkpoint, {
      alignment: input.alignment,
      entries: input.entries,
      runRoot: input.runRoot,
      ledgerPath: input.ledgerPath,
      satisfied: input.satisfied
    })
  );
}

export function annotateAlignmentCheckpoint(
  checkpoint: AlignmentCheckpointRef,
  input: Omit<AlignmentEvalInput, "contractCheckpoints">
): AlignmentCheckpointResult {
  const { alignment, entries, runRoot, ledgerPath, satisfied } = input;
  if (!alignment) {
    const entry: SatisfiedEntry = { evidenceIds: [], targetEventIds: [], timestamp: 0 };
    satisfied.set(checkpoint.id, entry);
    return {
      checkpointId: checkpoint.id,
      rule: "no-unreported-changes",
      outcome: { satisfied: true, entry },
      violations: [],
      alignmentStatus: "unavailable"
    };
  }
  const ts = Number.isNaN(Date.parse(alignment.capturedAt)) ? 0 : Date.parse(alignment.capturedAt);
  const violations: LedgerViolationDetail[] = [];
  for (const hit of alignment.phantom) {
    violations.push({
      checkpointId: checkpoint.id,
      code: "phantom-file",
      target: hit.target,
      suggestedFix: SUGGESTED_FIX_ALIGNMENT["phantom-file"],
      timestamp: ts
    });
  }
  if (alignment.snapshot.available) {
    const coverage = doneCoverageKeys(entries, runRoot, ledgerPath);
    const anchor = alignment.snapshot.repoRoot ?? alignment.cwd;
    for (const change of deriveSessionChanges(alignment.snapshot.porcelain, alignment.terminal.porcelain, anchor)) {
      if (!coverage.has(change.key)) {
        violations.push({
          checkpointId: checkpoint.id,
          code: "unreported-change",
          target: change.path,
          suggestedFix: SUGGESTED_FIX_ALIGNMENT["unreported-change"],
          timestamp: ts
        });
      }
    }
  }
  const ok = violations.length === 0;
  const entry: SatisfiedEntry | null = ok ? { evidenceIds: [], targetEventIds: [], timestamp: ts } : null;
  if (ok && entry) satisfied.set(checkpoint.id, entry);
  return {
    checkpointId: checkpoint.id,
    rule: checkpoint.when.rule,
    outcome: { satisfied: ok, entry },
    violations,
    alignmentStatus: alignment.snapshot.available ? "checked" : "unavailable"
  };
}

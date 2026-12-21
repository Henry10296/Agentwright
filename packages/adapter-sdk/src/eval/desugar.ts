import type { CheckpointRuleRef } from "../contract-config.js";
import { ANCHOR_IDENT } from "./predicates.js";
import { ident, list, num, str, type Sexpr } from "./reader.js";

/**
 * JSON -> tree desugar (EVALUATOR-DESIGN.md §4): a contract checkpoint's
 * `{"rule": name, "args"}` reference expands to a prepackaged predicate-combination
 * tree, one registry entry per rule so the documented custom-rule extension slot
 * keeps working in the tree form. Pure and total — no IO, no clock.
 *
 * Error strategy (fail-loud, §4): unknown rule names throw naming the rule and
 * listing the registry (the silent-pending fallback of wire.ts:243 is deliberately
 * not carried into the kernel; swapping it over is a SPEC-first behavior change
 * owned by P3 rewiring). Absent args take the wire.ts defaults (golden-master
 * parity for every shipped contract); present-but-malformed args — wrong types,
 * empty actionKinds, empty/missing `of`, all acceptance flags off — throw.
 *
 * The six shipped expansions are the §5 equivalence table; entry assembly per
 * rule is the §3.3 table, carried as an EntryAssembly tag the evaluator executes.
 */
export type EntryAssembly = "first-hit" | "anchor-targets" | "merge-anchors" | "completion-claim";

/**
 * Which evaluation branch owns a rule (LEDGER-CONTRACT-DESIGN.md v0.5 §4 [R4-M15]
 * two-pass structure): "default" = the κ first-hit tree evaluator
 * (eval/evaluator.ts); "ledger" = the stateful per-entry ledger branch
 * (eval/ledger-eval.ts); "alignment" = the external-truth reconciliation branch
 * (eval/alignment-eval.ts, S2 ledger promotion); "declared-only" = S1 placeholder
 * routing (SPEC §7.4), retained as a generic extension slot — no shipped rule
 * uses it since S2 moved `no-unreported-changes` to the alignment branch: the
 * kernel auto-satisfies a declared-only checkpoint with empty evidence (the
 * frozen degradation semantics "缺证据不构罪" degenerate case: no evidence yet,
 * vacuous pass, never a kill). The tree is a fail-loud stub, never executed.
 */
export type RuleEvaluator = "default" | "ledger" | "alignment" | "verify" | "declared-only";

export type DesugaredRule = {
  readonly rule: string;
  readonly tree: Sexpr;
  readonly entry: EntryAssembly;
  /** Original args (defaults baked into the tree); merge-anchors assembly reads `of`. */
  readonly args: Record<string, unknown>;
  /**
   * Optional session phase (§3.3, B-collection 2026-12-02): evaluated once after
   * the candidate loop failed every anchor — wire.ts session-wide fallbacks ran
   * after the full reflection loop, never inside a candidate's tree (the
   * per-candidate session-any placement let anchor 1's session branch outrun
   * anchor 2's reference branch). null when the rule has no session phase.
   */
  readonly fallback: Sexpr | null;
};

export type DesugarRuleShape = {
  readonly tree: (args: Record<string, unknown>) => Sexpr;
  readonly entry: EntryAssembly;
  /**
   * Optional evaluator-branch tag (LEDGER-CONTRACT-DESIGN.md v0.5 §4 [R4-M15]):
   * "ledger" routes the rule to the stateful ledger branch (eval/ledger-eval.ts);
   * missing = "default". The routing decision reads this only via
   * checkpointEvaluator.
   */
  readonly evaluator?: RuleEvaluator;
  /**
   * Optional session-phase builder (§3.3 session phase): return the fallback tree
   * when the rule's JSON flags declare a session-wide criterion, null otherwise.
   */
  readonly fallback?: (args: Record<string, unknown>) => Sexpr | null;
};

type RuleShape = DesugarRuleShape;

function optString(ruleName: string, args: Record<string, unknown>, key: string, fallback: string): string {
  const value = args[key];
  if (value === undefined) return fallback;
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`rule "${ruleName}": args.${key} must be a non-empty string`);
  }
  return value;
}

function optNumber(ruleName: string, args: Record<string, unknown>, key: string, fallback: number): number {
  const value = args[key];
  if (value === undefined) return fallback;
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`rule "${ruleName}": args.${key} must be a finite number`);
  }
  return value;
}

function optFlag(ruleName: string, args: Record<string, unknown>, key: string, fallback: boolean): boolean {
  const value = args[key];
  if (value === undefined) return fallback;
  if (typeof value !== "boolean") {
    throw new Error(`rule "${ruleName}": args.${key} must be a boolean`);
  }
  return value;
}

function optStringArray(
  ruleName: string,
  args: Record<string, unknown>,
  key: string,
  fallback?: readonly string[]
): readonly string[] {
  const value = args[key];
  if (value === undefined) {
    if (fallback === undefined) throw new Error(`rule "${ruleName}": args.${key} is required`);
    return fallback;
  }
  if (
    !Array.isArray(value) ||
    value.length === 0 ||
    value.some((item) => typeof item !== "string" || item.length === 0)
  ) {
    throw new Error(`rule "${ruleName}": args.${key} must be a non-empty array of non-empty strings`);
  }
  return value;
}

const actionKindsFilter = (kinds: readonly string[]): Sexpr => list(ident("kind"), ...kinds.map((name) => str(name)));

/** Ledger rules take no author args (fail-loud, §4): any present key throws. */
function requireNoArgs(ruleName: string, args: Record<string, unknown>): void {
  const keys = Object.keys(args);
  if (keys.length > 0) {
    throw new Error(`rule "${ruleName}": takes no args, got ${keys.map((key) => JSON.stringify(key)).join(", ")}`);
  }
}

const DESUGAR_RULES: Map<string, RuleShape> = new Map<string, RuleShape>([
  [
    "message-sent",
    {
      entry: "first-hit",
      tree: (args) => {
        const role = optString("message-sent", args, "role", "user");
        const min = optNumber("message-sent", args, "min", 1);
        // "type@role" compound atom (see predicates.ts eventMatchesKind): the bare
        // §5 row-1 sketch `(kind "message.sent" role)` is a type-name UNION under
        // §3.1 and cannot express the old rule-1 role filter (wire.ts:65-71).
        return list(ident("count"), list(ident("kind"), str(`message.sent@${role}`)), num(min));
      }
    }
  ],
  [
    "anchored-reflection",
    {
      entry: "anchor-targets",
      tree: () => list(ident("has-targets"), ident(ANCHOR_IDENT))
    }
  ],
  [
    "correction-applied",
    {
      entry: "first-hit",
      tree: (args) => {
        const kinds = optStringArray("correction-applied", args, "actionKinds", ["edit-tool", "validation"]);
        const filter = actionKindsFilter(kinds);
        const anchor = ident(ANCHOR_IDENT);
        const branches: Sexpr[] = [];
        if (optFlag("correction-applied", args, "acceptReferenceHit", true)) {
          branches.push(list(ident("references"), anchor, filter));
        }
        if (optFlag("correction-applied", args, "acceptActionAfter", true)) {
          branches.push(list(ident("after"), anchor, filter));
        }
        // P4 swap point (§8.1): the third declare criterion lands as shape A
        // `references-before`; the positional `before` branch here is the §4 desugar
        // sketch and stays off unless a contract explicitly sets the flag.
        // P4 (§8.1 shape A, both gates closed 2026-12-02): the third declare
        // criterion is the composite `references-before` — "the action the
        // declaration cites resolves AND is strictly earlier than the
        // declaration" (content binding ∧ time binding). The §4 positional
        // `(before R filter)` sketch was falsified by review F1 (pure position
        // = no content binding: "anchor exists + any prior action" degrades to
        // the research wiring's existence check); the positional branch is
        // retired from the desugar — the `before` predicate itself stays in the
        // whitelist. Default = true (§8.1 second gate): with the §8.2 category
        // semantics (requested-with-pair counts as edit-tool action) the
        // diagnosis pins S 12/13 → PASS with i6 (honest "not fixed") correctly
        // rejected and N-layer 0/5 false passes.
        if (optFlag("correction-applied", args, "acceptActionBefore", true)) {
          branches.push(list(ident("references-before"), anchor, filter));
        }
        if (branches.length === 0) {
          throw new Error('rule "correction-applied": every acceptance flag is disabled — the checkpoint could never be satisfied');
        }
        return list(ident("any"), ...branches);
      }
    }
  ],
  [
    "tool-completed-after-reflection",
    {
      entry: "first-hit",
      tree: () =>
        // §5 row 4 (A-collection 2026-12-02, user 拍"新"): per-anchor semantics —
        // (after-strict R any-tool) ∨ (references-pair R). The retired old
        // wire.ts:130-140 global min/union scan is an implementation accident, not
        // a designed semantic; the 63/192 golden-master evidence diffs are the
        // deliberate semantic update (red-green 192/0 identical, S13/L12/N5
        // evidence-equal). No failure-output filter (F2): both branches only
        // inspect type + time/reference.
        list(
          ident("any"),
          list(ident("after-strict"), ident(ANCHOR_IDENT), list(ident("kind"), str("any-tool"))),
          list(ident("references-pair"), ident(ANCHOR_IDENT))
        )
    }
  ],
  [
    "test-success-after-correction",
    {
      entry: "first-hit",
      tree: (args) => {
        const test = list(ident("test-success"));
        const anchor = ident(ANCHOR_IDENT);
        const branches: Sexpr[] = [];
        if (optFlag("test-success-after-correction", args, "acceptReferenceHit", true)) {
          branches.push(list(ident("references"), anchor, test));
        }
        if (optFlag("test-success-after-correction", args, "acceptActionAfter", true)) {
          branches.push(list(ident("after"), anchor, test));
        }
        if (branches.length === 0) {
          // Session-only flag combination: the anchor-independent fallback tree becomes
          // the whole rule (evaluated once — identical result for every candidate).
          if (optFlag("test-success-after-correction", args, "acceptSessionAnyTest", true)) {
            return list(ident("session-any"), test);
          }
          throw new Error(
            'rule "test-success-after-correction": every acceptance flag is disabled — the checkpoint could never be satisfied'
          );
        }
        return list(ident("any"), ...branches);
      },
      fallback: (args) => {
        // §3.3 session phase (wire.ts:165-172): only after every candidate's
        // reference/after branches missed — never short-circuiting inside a
        // candidate's tree (B-collection 2026-12-02, eliminates the per-candidate
        // session-any 抢跑 divergence class golden-master never sampled).
        if (!optFlag("test-success-after-correction", args, "acceptSessionAnyTest", true)) return null;
        return list(ident("session-any"), list(ident("test-success")));
      }
    }
  ],
  [
    "all-satisfied",
    {
      entry: "merge-anchors",
      tree: (args) => {
        // wire.ts degrades an empty `of` to never-satisfied; the kernel refuses the
        // contract instead (fail-loud, §4).
        const required = optStringArray("all-satisfied", args, "of");
        return list(ident("all"), ...required.map((checkpointId) => list(ident("satisfied"), ident(checkpointId))));
      }
    }
  ],
  [
    "commit-with-completion-claim",
    {
      entry: "completion-claim",
      tree: (args) => {
        // Candidate D v2 (criteria-frozen, test-results/d2-completion-claim/criteria-frozen.md §1):
        // commit = all-satisfied(`of`) ∧ completion-claim-consistent. The satisfied
        // atoms evaluate ahead of the declaration scan; the evaluator's candidate
        // loop then supplies κ reflections in trace order, so the first anchor at
        // any trace position with targets resolving strictly earlier wins — the
        // frozen §1.3 "最早一条宣告（trace 序 first-hit）". v1's tail window and
        // its windowSize/minChars args are abolished (frozen §0: position proxy
        // dropped); `of` is the only author-facing arg.
        const required = optStringArray("commit-with-completion-claim", args, "of");
        return list(
          ident("all"),
          ...required.map((checkpointId) => list(ident("satisfied"), ident(checkpointId))),
          list(ident("completion-claim-consistent"), ident(ANCHOR_IDENT))
        );
      }
    }
  ],
  // ---- Ledger rule family (S2, LEDGER-CONTRACT-DESIGN.md v0.5 §3/§4): routed to
  // the stateful ledger branch (eval/ledger-eval.ts) via evaluator: "ledger" —
  // the κ first-hit loop never runs these. `entry: "first-hit"` is therefore
  // never executed for this family: the ledger branch assembles its own per-entry
  // evidence (design §3 L3/L4). amend-valid/exists trees are fail-loud stubs —
  // neither branch's happy path runs them, and if the default evaluator ever
  // did, the non-whitelisted "ledger-branch" predicate throws (deliberate).
  // plan-covered/done-grounded trees ARE executed by the ledger branch as
  // per-entry criterion carriers (anchor = the entry under iteration, R).
  [
    "ledger-plan-covered",
    {
      entry: "first-hit",
      evaluator: "ledger",
      tree: (args) => {
        requireNoArgs("ledger-plan-covered", args);
        // L3 per-entry criterion, first-action reading [R B4]: any qualified
        // action on the target before the declaration = late declaration.
        return list(ident("entry-before-action"), ident(ANCHOR_IDENT));
      }
    }
  ],
  [
    "ledger-done-grounded",
    {
      entry: "first-hit",
      evaluator: "ledger",
      tree: (args) => {
        requireNoArgs("ledger-done-grounded", args);
        // L4 per-entry criterion, any-before reading: ≥1 qualified action on the
        // target strictly before the done entry.
        return list(ident("entry-after-action"), ident(ANCHOR_IDENT));
      }
    }
  ],
  [
    "ledger-amend-valid",
    {
      entry: "first-hit",
      evaluator: "ledger",
      tree: (args) => {
        requireNoArgs("ledger-amend-valid", args);
        // Fail-loud stub: L5 amend legality lives in the ledger branch's
        // stateful surviving-set scan, not in a tree.
        return list(ident("ledger-branch"), str("amend-valid"));
      }
    }
  ],
  [
    "ledger-exists",
    {
      entry: "first-hit",
      evaluator: "ledger",
      tree: (args) => {
        requireNoArgs("ledger-exists", args);
        // Fail-loud stub: L1 existence lives in the ledger branch.
        return list(ident("ledger-branch"), str("exists"));
      }
    }
  ],
  // ---- Alignment rule family (S2, LEDGER-PROMOTION-DESIGN.md v0.2 §5/§7 B2 +
  // §7.5 M7): routed to the external-truth reconciliation branch
  // (eval/alignment-eval.ts) via evaluator: "alignment". The κ first-hit loop and
  // the ledger branch's per-entry trees never run this rule; the SessionStop hook's
  // frozen companion is the judgment input. `entry: "first-hit"` is never executed:
  // the tree is a fail-loud stub — if some future code path evaluates it, the
  // unknown predicate throws (deliberate).
  [
    "no-unreported-changes",
    {
      entry: "first-hit",
      evaluator: "alignment",
      tree: (args) => {
        requireNoArgs("no-unreported-changes", args);
        // Fail-loud stub: the real unreported-change judgment lives in
        // eval/alignment-eval.ts over the frozen alignment companion.
        return list(ident("alignment-branch"), str("no-unreported-changes"));
      }
    }
  ],
  // ---- Zero-vocab verify rule family (frozen criteria zero-vocab §2, 2026-12-21):
  // routed to the declared-command verification branch (eval/verify-eval.ts) via
  // evaluator: "verify". Judgment = structural only: declared testCommands
  // (exact/prefix string match against the Bash command string), the platform
  // failure bit (failed: true), and trace order — the frozen "禁止猜文字" binding.
  // Takes no author args (the commands are declared at the CONTRACT level via
  // config.testCommands, not per-checkpoint). `entry: "first-hit"` is never
  // executed: the tree is a fail-loud stub.
  [
    "declared-test-after-work",
    {
      entry: "first-hit",
      evaluator: "verify",
      tree: (args) => {
        requireNoArgs("declared-test-after-work", args);
        // Fail-loud stub: the real declared-command judgment lives in
        // eval/verify-eval.ts over the resolved testCommands context.
        return list(ident("verify-branch"), str("declared-test-after-work"));
      }
    }
  ]
]);

/**
 * Which evaluation branch owns a rule (LEDGER-CONTRACT-DESIGN.md v0.5 §4 [R4-M15]):
 * the kernel routes ledger-tagged rules to the ledger branch (eval/ledger-eval.ts)
 * and everything else to the default tree evaluator. Unknown names read as
 * "default" — desugarRule is where they fail loud.
 */
export function checkpointEvaluator(ruleName: string): RuleEvaluator {
  return DESUGAR_RULES.get(ruleName)?.evaluator ?? "default";
}

/** Expand a contract rule reference to its tree + entry-assembly declaration. */
export function desugarRule(rule: CheckpointRuleRef): DesugaredRule {
  const shape = DESUGAR_RULES.get(rule.rule);
  if (!shape) {
    throw new Error(
      `unknown checkpoint rule "${rule.rule}" — register it in the desugar registry or use one of: ${listDesugarRules().join(", ")}`
    );
  }
  const args = rule.args ?? {};
  const fallback = shape.fallback ? shape.fallback(args) : null;
  return { rule: rule.rule, tree: shape.tree(args), entry: shape.entry, args, fallback };
}

export function listDesugarRules(): string[] {
  return [...DESUGAR_RULES.keys()].sort();
}

/**
 * Read-only registry view for metadata tooling (P5 registry pin, eval/registry-meta.ts):
 * every registered shape with its name, sorted by name so the enumeration order is
 * process-independent. Pure inspection — no registration, no expansion.
 */
export function listDesugarRuleShapes(): ReadonlyArray<readonly [string, DesugarRuleShape]> {
  return [...DESUGAR_RULES.entries()]
    .sort((left, right) => (left[0] < right[0] ? -1 : left[0] > right[0] ? 1 : 0))
    .map((entry) => [entry[0], entry[1]] as const);
}

/**
 * Extension slot (CONTRACTS.md:54, EVALUATOR-DESIGN.md §4): register a custom
 * rule's desugar shape — tree builder + §3.3 entry assembly — so JSON contracts
 * can reference it by name. Shipped six occupy fixed names; a registration with
 * an existing name overwrites it (old registerCheckpointRule Map.set semantics).
 */
export function registerDesugarRule(name: string, shape: DesugarRuleShape): void {
  DESUGAR_RULES.set(name, shape);
}

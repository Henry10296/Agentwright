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
export type EntryAssembly = "first-hit" | "anchor-targets" | "merge-anchors";

export type DesugaredRule = {
  readonly rule: string;
  readonly tree: Sexpr;
  readonly entry: EntryAssembly;
  /** Original args (defaults baked into the tree); merge-anchors assembly reads `of`. */
  readonly args: Record<string, unknown>;
};

type RuleShape = {
  readonly tree: (args: Record<string, unknown>) => Sexpr;
  readonly entry: EntryAssembly;
};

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

const DESUGAR_RULES: ReadonlyMap<string, RuleShape> = new Map<string, RuleShape>([
  [
    "message-sent",
    {
      entry: "first-hit",
      tree: (args) => {
        const role = optString("message-sent", args, "role", "user");
        const min = optNumber("message-sent", args, "min", 1);
        return list(ident("count"), list(ident("kind"), str("message.sent"), str(role)), num(min));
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
        if (optFlag("correction-applied", args, "acceptActionBefore", false)) {
          branches.push(list(ident("before"), anchor, filter));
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
        // §5 row 4: no failure-output filter — "any-tool" is a pure type filter.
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
        if (optFlag("test-success-after-correction", args, "acceptSessionAnyTest", true)) {
          branches.push(list(ident("session-any"), test));
        }
        if (branches.length === 0) {
          throw new Error(
            'rule "test-success-after-correction": every acceptance flag is disabled — the checkpoint could never be satisfied'
          );
        }
        return list(ident("any"), ...branches);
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
  ]
]);

/** Expand a contract rule reference to its tree + entry-assembly declaration. */
export function desugarRule(rule: CheckpointRuleRef): DesugaredRule {
  const shape = DESUGAR_RULES.get(rule.rule);
  if (!shape) {
    throw new Error(
      `unknown checkpoint rule "${rule.rule}" — register it in the desugar registry or use one of: ${listDesugarRules().join(", ")}`
    );
  }
  const args = rule.args ?? {};
  return { rule: rule.rule, tree: shape.tree(args), entry: shape.entry, args };
}

export function listDesugarRules(): string[] {
  return [...DESUGAR_RULES.keys()].sort();
}

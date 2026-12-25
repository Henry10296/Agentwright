import { createHash } from "node:crypto";
import { listDesugarRuleShapes } from "./desugar.js";
import { MAX_TREE_DEPTH } from "./evaluator.js";
import { ANCHOR_IDENT, PREDICATES, type PredImpl } from "./predicates.js";

/**
 * Registry metadata (P5 "judgedWith"): every verdict must record which version of
 * the rule registry judged it, so verdicts stay attributable as predicates and
 * desugar shapes evolve. Two artifacts:
 *
 * 1. {@link compilePredicateTableHash} — a sha256 over the loaded registry's shape
 *    fingerprint: predicate names + each impl's `Function.toString()`, and per
 *    desugar rule the entry assembly + tree/fallback builder source. Function text
 *    is token-canonicalized before hashing: the two build contexts that execute
 *    this module (tsc workspace dist, esbuild CLI bundle) emit different text for
 *    the same source, and a raw `toString()` hash diverges between them (observed:
 *    tsc-dist hash != shipped-bundle hash). The canonicalizer strips emit-style
 *    artifacts (comments, `void 0`, `/* @__PURE__ *`+`/`, `\uXXXX` escapes,
 *    whitespace), leaving the token stream — so both contexts hash identically,
 *    and any real edit to a code token still flips the hash.
 * 2. {@link PINNED_HASH} — the expected hash, re-pinned only by
 *    `scripts/research/regen-registry-hash.mjs`. The pin lives as a compiled
 *    constant (not a JSON sidecar) so the runtime pin can never drift from the
 *    built CLI: one source of truth, no file lookup at judgment time.
 *
 * Bump protocol (enforced by registry-meta.test.mjs = the CI assertion): any
 * change to predicates.ts / desugar.ts / evaluator.ts constants flips the live
 * hash → `assertRegistryPinned` throws → npm test fails → bump
 * {@link REGISTRY_VERSION} and run the regen script.
 *
 * Deliberate limits (shape hashing, per the P5 spec): the fingerprint sees the
 * predicate implementations' and tree builders' own source text only — a semantic
 * edit confined to a helper a predicate calls (e.g. optString in desugar.ts) does
 * not flip the hash. Covering transitive helpers would mean hashing module source,
 * not the registry shape; the verdict-level protection for those edits stays the
 * golden-master corpus.
 */

/** Monotonic version of the rule registry; v1 = P4 table, v2 = candidate D v2 completion-claim-consistent (2026-12-03; v1 tail-window shape was never committed), v3 = ledger contract rules + entry predicates (S2, LEDGER-CONTRACT-DESIGN.md v0.5), v4 = checkpoint na third state (kernel adjudication + commit all-satisfied eats na; frozen criteria na-second-state §1/§4, 2026-12-20), v5 = S1 ledger-promotion: declared-only evaluator branch + no-unreported-changes placeholder rule (SPEC §7.4, LEDGER-PROMOTION-DESIGN.md v0.2), v6 = S2 ledger promotion: alignment evaluator branch (no-unreported-changes real judgment over the frozen companion) + κ exit gating (na off for 0.0.6), v7 = zero-vocab retirement (frozen criteria test-results/zero-vocab/criteria-frozen.md, 2026-12-21): declared-test-after-work verify rule + verify evaluator branch + qualified-action failure-bit exclusion (isQualifiedActionEvent failedIdSet) + edit-tool/test-success judgments relocated to the legacy service, v8 = 0.4.0 κ removal (SPEC §7.4/§8): the legacy service is deleted — the "test-success" whitelist predicate and the "edit-tool" kind category are removed, the correction-applied and test-success-after-correction desugar rules are retired from the registry, and the na third-state machinery (legacy-contract behavior) is deleted from the kernel, v9 = 0.4.1 verify hardening (review round 2, impl notes test-results/zero-vocab/v041-impl-notes.md): S1 package-manager indirect call forms in the verify-source fallback (npm/pnpm/yarn/bun test + run test), S2 compound-command matching (top-level && / ; segmentation with a word-boundary prefix rule, || short-circuit never counts, informational flags --help/-h/--version never count), S3 the UNVERIFIED checkpoint status (started-event marker, pass-shaped, never silent). The predicate-table hash is UNCHANGED (the fingerprint sees predicates.ts/desugar.ts/evaluator.ts only; verify-source/verify-eval live outside it) — this is a version-only bump registered per the bump protocol's rule-face clause. */
export const REGISTRY_VERSION = 9;

/**
 * Expected {@link compilePredicateTableHash} for {@link REGISTRY_VERSION}. All-zero
 * placeholder until `scripts/research/regen-registry-hash.mjs` pins it (and the
 * only legitimate way to change it).
 */
export const PINNED_HASH = "e707828c77e16453df462d70ee3df186fd37072c7191f40145fc491c6d004f4f";

/** The trace schema the judgment semantics (eval kernel + gate engine) are defined over. */
export const TRACE_SCHEMA_VERSION = "0.0.7";

/** Provenance stamp written onto every judgment output (test results + reports). */
export type JudgedWith = {
  readonly schemaVersion: typeof TRACE_SCHEMA_VERSION;
  /**
   * Version field(s) of the contract(s) the run judged: the applied `--contract`
   * config after a retest, else the contract records the traces declare. null when
   * no contract is in play (vacuous verdict). Multiple distinct versions (mixed
   * corpus) are joined sorted with ",".
   */
  readonly contractVersion: string | null;
  readonly registryVersion: number;
  readonly predicateTableHash: string;
};

/** Compute the run's judgedWith stamp: schema + contract versions + live registry identity. */
export function buildJudgedWith(contractVersion: string | null = null): JudgedWith {
  return {
    schemaVersion: TRACE_SCHEMA_VERSION,
    contractVersion,
    registryVersion: REGISTRY_VERSION,
    predicateTableHash: compilePredicateTableHash()
  };
}

/**
 * CI assertion (P5): the live registry must be the pinned one. A mismatch means
 * predicates/desugar/evaluator constants changed without the bump protocol —
 * npm test fails until the registry is versioned and re-pinned.
 */
export function assertRegistryPinned(expected: string = PINNED_HASH): void {
  const live = compilePredicateTableHash();
  if (live !== expected) {
    throw new Error(
      `registry hash mismatch: live ${live} != pinned ${expected}.\n` +
        "The predicate table or desugar registry changed without a version bump.\n" +
        "Bump REGISTRY_VERSION in packages/adapter-sdk/src/eval/registry-meta.ts, then run\n" +
        "`node scripts/research/regen-registry-hash.mjs` to re-pin (after npm run build)."
    );
  }
}

/**
 * sha256 over the registry's shape fingerprint (deterministic across processes on
 * the same build; see the module doc). Names sort by UTF-16 code-unit order —
 * deliberately not localeCompare, which is locale-dependent.
 */
export function compilePredicateTableHash(): string {
  return createHash("sha256").update(registryFingerprint(), "utf8").digest("hex");
}

/** Canonical serialization of the loaded registry; the hash input. */
function registryFingerprint(): string {
  const lines: string[] = [
    "agentwright-registry-fingerprint v1",
    `anchor=${ANCHOR_IDENT}`,
    `max-tree-depth=${MAX_TREE_DEPTH}`
  ];
  for (const [name, impl] of sortedPredicates()) {
    lines.push(`predicate ${name}`, normalizedSource(impl.toString()));
  }
  for (const [name, shape] of listDesugarRuleShapes()) {
    lines.push(`rule ${name}`, `entry=${shape.entry}`, `evaluator=${shape.evaluator ?? "default"}`, normalizedSource(shape.tree.toString()));
    lines.push(shape.fallback ? `fallback ${normalizedSource(shape.fallback.toString())}` : "fallback null");
  }
  return lines.join("\n");
}

/**
 * Token-skeleton canonicalization (see the module doc): both build contexts that
 * execute this module — the tsc workspace dist and the esbuild CLI bundle — must
 * produce the same fingerprint, but they emit different text for the same source.
 * Observed emit-style artifact classes (esbuild vs tsc): body comments dropped,
 * `undefined` printed as `void 0`, `/* @__PURE__ *`+`/` annotations inserted,
 * non-ASCII escaped as `\uXXXX`, whitespace reflowed, redundant parentheses
 * dropped (tsc preserves source parens; esbuild prints its own). The pipeline
 * strips every one of those classes, leaving a punctuation-free token skeleton;
 * it runs identically on whichever context's text, so both sides converge. A real
 * edit to any surviving token (identifier, literal, operator, keyword) still
 * flips the hash.
 */
function normalizedSource(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "") // block comments, incl. esbuild's /* @__PURE__ */
    .replace(/\/\/[^\n\r]*/g, "") // line comments (tsc keeps them; esbuild drops them)
    .replace(/\bvoid\s+0\b/g, "undefined") // esbuild prints undefined as void 0
    .replace(/\\u\{?([0-9a-fA-F]{4,6})\}?/g, (_match, hex) => String.fromCodePoint(parseInt(hex, 16))) // esbuild escapes non-ASCII
    .replace(/[()\[\]{},;'"`\s]/g, ""); // parens/braces/quotes/whitespace: emit formatting
}

function sortedPredicates(): ReadonlyArray<readonly [string, PredImpl]> {
  return [...PREDICATES.entries()].sort((left, right) => (left[0] < right[0] ? -1 : left[0] > right[0] ? 1 : 0));
}

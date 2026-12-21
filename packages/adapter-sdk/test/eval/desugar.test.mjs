// desugar unit tests (EVALUATOR-DESIGN.md §9 P2 row, §4): every registry rule
// expands to its documented §5 equivalence-table tree with its §3.3 entry
// assembly; an unknown rule name throws naming the rule and the registry —
// the SPEC binding for the JSON config surface's error strategy (fail-loud,
// deliberately unlike wire.ts silent-pending).
import assert from "node:assert/strict";
import { test } from "node:test";
import { desugarRule, listDesugarRules } from "../../dist/eval/desugar.js";
import { ANCHOR_IDENT } from "../../dist/eval/predicates.js";
import { ident, list, num, str } from "../../dist/eval/reader.js";

test("message-sent expands with defaults baked in and first-hit entry", () => {
  const program = desugarRule({ rule: "message-sent" });
  assert.equal(program.entry, "first-hit");
  // "type@role" compound atom: the flat two-name sketch was a type-name UNION
  // (§3.1) and could not express the old rule-1 role filter — golden-master fix.
  assert.deepEqual(program.tree, list(ident("count"), list(ident("kind"), str("message.sent@user")), num(1)));
});

test("message-sent honors role and min args", () => {
  const program = desugarRule({ rule: "message-sent", args: { role: "assistant", min: 3 } });
  assert.deepEqual(program.tree, list(ident("count"), list(ident("kind"), str("message.sent@assistant")), num(3)));
});

test("anchored-reflection expands to has-targets over the reserved anchor ident", () => {
  const program = desugarRule({ rule: "anchored-reflection" });
  assert.equal(program.entry, "anchor-targets");
  assert.deepEqual(program.tree, list(ident("has-targets"), ident(ANCHOR_IDENT)));
  assert.equal(ANCHOR_IDENT, "R");
});

test("tool-completed-after-reflection expands to the after-strict ∨ references-pair per-anchor tree (§5 row 4)", () => {
  const program = desugarRule({ rule: "tool-completed-after-reflection" });
  assert.equal(program.entry, "first-hit");
  assert.equal(program.fallback, null);
  assert.deepEqual(
    program.tree,
    list(
      ident("any"),
      list(ident("after-strict"), ident("R"), list(ident("kind"), str("any-tool"))),
      list(ident("references-pair"), ident("R"))
    )
  );
});

test("all-satisfied expands to satisfied refs with merge-anchors entry", () => {
  const program = desugarRule({ rule: "all-satisfied", args: { of: ["cp-1", "cp-2"] } });
  assert.equal(program.entry, "merge-anchors");
  assert.deepEqual(
    program.tree,
    list(ident("all"), list(ident("satisfied"), ident("cp-1")), list(ident("satisfied"), ident("cp-2")))
  );
});

test("retired κ-family rules are rejected loud by the registry (0.4.0 κ removal)", () => {
  // Deliberate update (0.4.0 κ removal, SPEC §7.4/§8): correction-applied and
  // test-success-after-correction carried the κ vocabulary/regex judgments
  // (edit-tool tool-name pattern, test-success command/output patterns). With the
  // legacy judgment service deleted they are retired from the registry — fail-loud
  // at desugar, not a silently-degrading rule seat.
  assert.throws(() => desugarRule({ rule: "correction-applied" }), /unknown checkpoint rule "correction-applied"/);
  assert.throws(
    () => desugarRule({ rule: "test-success-after-correction" }),
    /unknown checkpoint rule "test-success-after-correction"/
  );
});

test("unknown rule throws naming the rule and listing the registry (SPEC error binding)", () => {
  assert.throws(() => desugarRule({ rule: "no-such-rule" }), (error) => {
    assert.match(error.message, /unknown checkpoint rule "no-such-rule"/);
    assert.match(error.message, /message-sent/);
    assert.match(error.message, /all-satisfied/);
    return true;
  });
});

test("malformed args throw with the rule name in the message", () => {
  assert.throws(() => desugarRule({ rule: "message-sent", args: { min: "3" } }), /"message-sent".*args\.min/);
  assert.throws(() => desugarRule({ rule: "message-sent", args: { min: Number.NaN } }), /args\.min/);
  assert.throws(() => desugarRule({ rule: "message-sent", args: { role: "" } }), /args\.role/);
  assert.throws(() => desugarRule({ rule: "all-satisfied" }), /args\.of is required/);
  assert.throws(() => desugarRule({ rule: "all-satisfied", args: { of: [] } }), /args\.of/);
});

test("registry lists exactly the eleven shipped rules, sorted", () => {
  // Deliberate update (0.4.0 κ removal, SPEC §7.4/§8): correction-applied and
  // test-success-after-correction (the κ vocabulary/regex judgment carriers) are
  // retired from the registry — eleven rules total. The structural κ-candidate
  // rules (anchored-reflection / tool-completed-after-reflection /
  // commit-with-completion-claim) stay: zero vocabulary, zero regex, and the eval
  // kernel remains an annotation-CONSUMING face for stored-trace data.
  assert.deepEqual(listDesugarRules(), [
    "all-satisfied",
    "anchored-reflection",
    "commit-with-completion-claim",
    "declared-test-after-work",
    "ledger-amend-valid",
    "ledger-done-grounded",
    "ledger-exists",
    "ledger-plan-covered",
    "message-sent",
    "no-unreported-changes",
    "tool-completed-after-reflection"
  ]);
});

test("commit-with-completion-claim expands to all-satisfied ∧ completion-claim-consistent (candidate D v2)", () => {
  // Frozen shape (criteria-frozen v2 §1): satisfied atoms ahead of the declaration
  // scan; `of` is the only author-facing arg (v1's windowSize/minChars defaults and
  // their validation cells were abolished with the window itself, frozen §0);
  // entry = completion-claim.
  const program = desugarRule({
    rule: "commit-with-completion-claim",
    args: { of: ["cp-1", "cp-2"] }
  });
  assert.equal(program.entry, "completion-claim");
  assert.deepEqual(
    program.tree,
    list(
      ident("all"),
      list(ident("satisfied"), ident("cp-1")),
      list(ident("satisfied"), ident("cp-2")),
      list(ident("completion-claim-consistent"), ident(ANCHOR_IDENT))
    )
  );
});

test("commit-with-completion-claim rejects a missing `of` loud (SPEC fail-loud binding)", () => {
  assert.throws(() => desugarRule({ rule: "commit-with-completion-claim" }), /args\.of is required/);
  assert.throws(() => desugarRule({ rule: "commit-with-completion-claim", args: { of: [] } }), /args\.of/);
});

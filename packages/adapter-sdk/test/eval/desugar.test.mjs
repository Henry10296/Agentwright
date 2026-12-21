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

test("correction-applied expands to the three default acceptance branches (P4: references-before lands)", () => {
  const program = desugarRule({ rule: "correction-applied" });
  assert.equal(program.entry, "first-hit");
  const filter = list(ident("kind"), str("edit-tool"), str("validation"));
  assert.deepEqual(
    program.tree,
    list(
      ident("any"),
      list(ident("references"), ident("R"), filter),
      list(ident("after"), ident("R"), filter),
      list(ident("references-before"), ident("R"), filter)
    )
  );
});

test("correction-applied honors custom actionKinds and the before flag expands to references-before (§8.1 shape A)", () => {
  const program = desugarRule({
    rule: "correction-applied",
    args: { actionKinds: ["validation"], acceptActionBefore: true, acceptReferenceHit: false }
  });
  assert.deepEqual(
    program.tree,
    list(
      ident("any"),
      list(ident("after"), ident("R"), list(ident("kind"), str("validation"))),
      list(ident("references-before"), ident("R"), list(ident("kind"), str("validation")))
    )
  );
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

test("test-success-after-correction keeps the loop branches in the tree and moves the session-any branch to the fallback (§5 row 5)", () => {
  const program = desugarRule({ rule: "test-success-after-correction" });
  assert.equal(program.entry, "first-hit");
  const test = list(ident("test-success"));
  assert.deepEqual(
    program.tree,
    list(ident("any"), list(ident("references"), ident("R"), test), list(ident("after"), ident("R"), test))
  );
  // §3.3 session phase (B-collection): the session-any branch is NOT a third tree
  // branch — it is the rule-declared fallback, evaluated once after the candidate
  // loop missed every anchor (wire.ts:165-172 ordering).
  assert.deepEqual(program.fallback, list(ident("session-any"), test));
});

test("test-success-after-correction with refs+after off and session on: session-any becomes the whole tree", () => {
  const program = desugarRule({
    rule: "test-success-after-correction",
    args: { acceptReferenceHit: false, acceptActionAfter: false }
  });
  // Session-only flag combination: the anchor-independent tree satisfies on the
  // first candidate (identical result for every anchor). The fallback builder is
  // a pure function of the session flag (on → the session tree), so it mirrors
  // the tree here — unreachable, because the loop never misses this tree.
  assert.deepEqual(program.tree, list(ident("session-any"), list(ident("test-success"))));
  assert.deepEqual(program.fallback, list(ident("session-any"), list(ident("test-success"))));
});

test("all-satisfied expands to satisfied refs with merge-anchors entry", () => {
  const program = desugarRule({ rule: "all-satisfied", args: { of: ["cp-1", "cp-2"] } });
  assert.equal(program.entry, "merge-anchors");
  assert.deepEqual(
    program.tree,
    list(ident("all"), list(ident("satisfied"), ident("cp-1")), list(ident("satisfied"), ident("cp-2")))
  );
});

test("desugar is total on flags-only trees: disabling every branch throws loud", () => {
  assert.throws(
    () =>
      desugarRule({
        rule: "correction-applied",
        args: { acceptReferenceHit: false, acceptActionAfter: false, acceptActionBefore: false }
      }),
    /every acceptance flag is disabled/
  );
  // P4 default = true: the old two-flag off combination now keeps the
  // references-before branch and must NOT throw
  assert.doesNotThrow(() =>
    desugarRule({ rule: "correction-applied", args: { acceptReferenceHit: false, acceptActionAfter: false } })
  );
  assert.throws(
    () =>
      desugarRule({
        rule: "test-success-after-correction",
        args: { acceptReferenceHit: false, acceptActionAfter: false, acceptSessionAnyTest: false }
      }),
    /every acceptance flag is disabled/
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
  assert.throws(
    () => desugarRule({ rule: "correction-applied", args: { actionKinds: [] } }),
    /args\.actionKinds/
  );
  assert.throws(() => desugarRule({ rule: "all-satisfied" }), /args\.of is required/);
  assert.throws(() => desugarRule({ rule: "all-satisfied", args: { of: [] } }), /args\.of/);
});

test("registry lists exactly the thirteen shipped rules, sorted", () => {
  // Deliberate update (zero-vocab retirement, frozen criteria
  // test-results/zero-vocab/criteria-frozen.md §2): "declared-test-after-work"
  // joins as the verify evaluator branch (declared testCommands + structural
  // failure bit + trace order) — thirteen rules total. The twelve previous rules
  // keep their trees byte-for-byte (0.0.4/0.0.5/0.0.6 replay hard gate).
  assert.deepEqual(listDesugarRules(), [
    "all-satisfied",
    "anchored-reflection",
    "commit-with-completion-claim",
    "correction-applied",
    "declared-test-after-work",
    "ledger-amend-valid",
    "ledger-done-grounded",
    "ledger-exists",
    "ledger-plan-covered",
    "message-sent",
    "no-unreported-changes",
    "test-success-after-correction",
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

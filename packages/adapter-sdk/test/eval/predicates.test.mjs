// predicates whitelist spot-checks (EVALUATOR-DESIGN.md §9 P2 row, §3.1):
// exact whitelist membership, the declared boundary semantics (after >=,
// after-strict >, before <), kind categories incl. any-tool's deliberate lack
// of a failure-output filter, evidence filters, coercions, and arity/type
// errors — all fail-loud, no silent guessing (§4).
import assert from "node:assert/strict";
import { test } from "node:test";
import { ANCHOR_IDENT, PREDICATES } from "../../dist/eval/predicates.js";
import { evalTree } from "../../dist/eval/evaluator.js";
import { ident, list, num, str } from "../../dist/eval/reader.js";
import {
  artifact,
  completed,
  makeCtx,
  msg,
  reflection,
  requested,
  validationFinished,
  validationStarted
} from "./_fixture.mjs";

const kind = (...names) => list(ident("kind"), ...names.map((name) => str(name)));
const ids = (result) => result.value.map((event) => event.id);

test("whitelist is exactly the 18 §3.1 names", () => {
  assert.deepEqual([...PREDICATES.keys()].sort(), [
    "after",
    "after-strict",
    "all",
    "any",
    "before",
    "count",
    "exists",
    "has-targets",
    "kind",
    "not",
    "references",
    "references-pair",
    "resolves",
    "satisfied",
    "session-any",
    "test-success",
    "tool-after-or-referenced",
    "within-scope"
  ]);
});

test("kind filters by exact type, category, and any-tool ignores failure output (§5 row 4)", () => {
  const events = [
    msg("m1", "user", "hi", 10),
    requested("r1", "tc-1", "edit-file", { file: "a.ts" }, 20),
    completed("c1", "tc-1", "edit-file", "Error: failed badly", 30),
    completed("c2", "tc-2", "terminal", "ok", 40),
    validationStarted("v0", 50),
    validationFinished("v1", "passed", 60)
  ];
  const ctx = makeCtx(events);
  assert.deepEqual(ids(evalTree(kind("message.sent"), ctx)), ["m1"]);
  assert.deepEqual(ids(evalTree(kind("tool_call.requested"), ctx)), ["r1"]);
  // category: validation covers started + finished
  assert.deepEqual(ids(evalTree(kind("validation"), ctx)), ["v0", "v1"]);
  // category: edit-tool keys off the tool NAME, not the output
  assert.deepEqual(ids(evalTree(kind("edit-tool"), ctx)), ["c1"]);
  // any-tool is a pure type filter: c1's failure output does NOT exclude it
  assert.deepEqual(ids(evalTree(kind("any-tool"), ctx)), ["c1", "c2"]);
  // multi-name filter unions in trace order
  assert.deepEqual(ids(evalTree(kind("message.sent", "artifact.created"), ctx)), ["m1"]);
});

test("after includes the anchor moment (>=), after-strict excludes it (>), before is strictly less (<)", () => {
  const events = [msg("m1", "user", "a", 99), msg("m2", "user", "b", 100), msg("m3", "user", "c", 101)];
  const ctx = makeCtx(events);
  const anchor = reflection("R1", [], 100);
  // positional lookups resolve to ONE event (hit shape), trace-order first
  const at = (pred) => {
    const result = evalTree(list(ident(pred), ident(ANCHOR_IDENT), kind("message.sent")), ctx, anchor);
    return result.value === null ? null : result.value.id;
  };
  assert.equal(at("after"), "m2");
  assert.equal(at("after-strict"), "m3");
  assert.equal(at("before"), "m1");
});

test("positional predicates without an anchor resolve to null, not an error", () => {
  const ctx = makeCtx([msg("m1", "user", "a", 10)]);
  const result = evalTree(list(ident("after"), ident(ANCHOR_IDENT), kind("message.sent")), ctx, null);
  assert.deepEqual(result, { kind: "hit", value: null });
});

test("references intersects anchor targets with the child set through the id index", () => {
  const events = [
    msg("m1", "user", "a", 10),
    completed("c1", "tc-1", "write-file", "ok", 20),
    completed("c2", "tc-2", "terminal", "ok", 30)
  ];
  const ctx = makeCtx(events);
  const anchor = reflection("R1", ["c1", "ghost-id"], 40);
  assert.deepEqual(
    evalTree(list(ident("references"), ident(ANCHOR_IDENT), kind("edit-tool")), ctx, anchor),
    { kind: "hit", value: events[1] }
  );
  // set mismatch and unresolvable target ids both fall to null
  assert.equal(evalTree(list(ident("references"), ident(ANCHOR_IDENT), kind("message.sent")), ctx, anchor).value, null);
});

test("references-pair finds the completed half of the anchor's requested/completed pair", () => {
  const events = [
    requested("r1", "tc-1", "edit-file", {}, 10),
    completed("c1", "tc-1", "edit-file", "ok", 20),
    requested("r2", "tc-2", "edit-file", {}, 30)
  ];
  const ctx = makeCtx(events);
  const anchor = reflection("R1", ["r1", "r2"], 40);
  assert.deepEqual(evalTree(list(ident("references-pair"), ident(ANCHOR_IDENT)), ctx, anchor), {
    kind: "hit",
    value: events[1]
  });
  const lonely = reflection("R2", ["r2"], 50);
  assert.equal(evalTree(list(ident("references-pair"), ident(ANCHOR_IDENT)), ctx, lonely).value, null);
});

test("has-targets checks non-emptiness only, without resolving (wire.ts:73-78 parity)", () => {
  const ctx = makeCtx([msg("m1", "user", "a", 10)]);
  assert.equal(evalTree(list(ident("has-targets"), ident(ANCHOR_IDENT)), ctx, reflection("R1", ["ghost"], 20)).value, true);
  assert.equal(evalTree(list(ident("has-targets"), ident(ANCHOR_IDENT)), ctx, reflection("R2", [], 20)).value, false);
  assert.equal(evalTree(list(ident("has-targets"), ident(ANCHOR_IDENT)), ctx, null).value, false);
});

test("session-any returns the trace-first match; exists/any/all/not compose booleans", () => {
  const events = [completed("c1", "tc-1", "terminal", "ok", 10), msg("m1", "user", "a", 20), msg("m2", "user", "b", 30)];
  const ctx = makeCtx(events);
  assert.deepEqual(evalTree(list(ident("session-any"), kind("message.sent")), ctx), { kind: "hit", value: events[1] });
  assert.equal(evalTree(list(ident("exists"), kind("message.sent")), ctx).value, true);
  assert.equal(evalTree(list(ident("exists"), kind("artifact.created")), ctx).value, false);
  assert.equal(evalTree(list(ident("any"), kind("artifact.created"), kind("message.sent")), ctx).value, true);
  assert.equal(evalTree(list(ident("all"), kind("message.sent"), kind("any-tool")), ctx).value, true);
  assert.equal(evalTree(list(ident("all"), kind("message.sent"), kind("artifact.created")), ctx).value, false);
  // not over an event set = complement; not over a bool = negation
  assert.deepEqual(ids(evalTree(list(ident("not"), kind("message.sent")), ctx)), ["c1"]);
  assert.equal(evalTree(list(ident("not"), list(ident("exists"), kind("message.sent"))), ctx).value, false);
});

test("tool-after-or-referenced with no reflections resolves to null, not an error (wire.ts:132 empty loop)", () => {
  const ctx = makeCtx([completed("e1", "tc-1", "Bash", "ok", 400)]);
  assert.deepEqual(evalTree(list(ident("tool-after-or-referenced")), ctx), { kind: "hit", value: null });
});

test("tool-after-or-referenced thresholds on the GLOBAL earliest reflection, not the iterated anchor (wire.ts:133)", () => {
  const events = [msg("m1", "user", "t", 100), completed("e1", "tc-1", "Bash", "ok", 400)];
  const ctx = makeCtx(events, { annotations: [reflection("r1", [], 300), reflection("r2", [], 500)] });
  // e1@400 is after the global min (300) but before r2@500 — a per-anchor tree
  // iterating r2 would miss it; the global scan pins min(...) across all anchors.
  const result = evalTree(list(ident("tool-after-or-referenced")), ctx, reflection("r2", [], 500));
  assert.equal(result.value.id, "e1");
});

test("tool-after-or-referenced unions every anchor's referenced toolCallIds, trace-first beats later completions (golden-master discriminator)", () => {
  const events = [
    msg("m1", "user", "t", 100),
    requested("rq2", "tc-r2", "Edit", "src/a.js", 110),
    completed("e2", "tc-r2", "Edit", "ok", 150),
    completed("e1", "tc-1", "Bash", "ok", 400)
  ];
  const ctx = makeCtx(events, { annotations: [reflection("r1", ["rq2"], 300), reflection("r2", [], 500)] });
  // r1 references tc-r2's requested half; the UNION covers it even though r1 is not
  // the anchor under iteration — trace order puts e2@150 before e1@400. The old
  // per-anchor tree took e1@400 (after-strict branch for r1) — 63/192 golden-master
  // evidence-attribution diffs; this cell pins the union + trace-first semantics.
  const result = evalTree(list(ident("tool-after-or-referenced")), ctx, null);
  assert.equal(result.value.id, "e2");
});

test("count passes at the exact boundary min == matches", () => {
  const ctx = makeCtx([msg("m1", "user", "a", 10), msg("m2", "assistant", "b", 20)]);
  assert.equal(evalTree(list(ident("count"), kind("message.sent"), num(2)), ctx).value, true);
  assert.equal(evalTree(list(ident("count"), kind("message.sent"), num(3)), ctx).value, false);
});

test("satisfied reads only the pre-seeded checkpoint map", () => {
  const ctx = makeCtx([], { satisfied: new Map([["cp-1", { evidenceIds: [], targetEventIds: [], timestamp: 0 }]]) });
  assert.equal(evalTree(list(ident("satisfied"), str("cp-1")), ctx).value, true);
  assert.equal(evalTree(list(ident("satisfied"), str("cp-ghost")), ctx).value, false);
});

test("test-success = passed validations plus non-failure test-command completions", () => {
  const events = [
    validationStarted("v0", 10),
    validationFinished("v1", "passed", 20),
    validationFinished("v2", "failed", 30),
    requested("r2", "tc-2", "run-tests", { command: "npm test" }, 40),
    completed("c2", "tc-2", "run-tests", "3 passing", 50),
    requested("r3", "tc-3", "run-build", { command: "npm run build" }, 60),
    completed("c3", "tc-3", "run-build", "webpack error: build failed", 70)
  ];
  const ctx = makeCtx(events);
  // v1: finished-passed; c2: requested command matches the test pattern and
  // output is clean; c3 excluded by the failure-output pattern despite being a
  // completed pair; v2 failed; v0 started.
  assert.deepEqual(ids(evalTree(list(ident("test-success")), ctx)), ["v1", "c2"]);
});

test("within-scope drops events hit by scope/tool/filesystem denies; claim denies are ignored in v0", () => {
  const events = [
    msg("m1", "user", "a", 10),
    completed("c1", "tc-1", "Write", "ok", 20),
    artifact("a1", "SRC\\Foo.ts", 30)
  ];
  const boundaries = [
    { id: "b1", kind: "scope", deny: ["message.sent"], severity: "minor" },
    { id: "b2", kind: "tool", deny: ["write"], severity: "minor" },
    { id: "b3", kind: "filesystem", deny: ["src/foo.ts"], severity: "minor" },
    { id: "b4", kind: "claim", deny: ["whatever"], severity: "minor" }
  ];
  const ctx = makeCtx(events, { boundaries });
  assert.deepEqual(ids(evalTree(list(ident("within-scope"), kind("message.sent")), ctx)), []);
  assert.deepEqual(ids(evalTree(list(ident("within-scope"), kind("any-tool")), ctx)), []);
  assert.deepEqual(ids(evalTree(list(ident("within-scope"), kind("artifact.created")), ctx)), []);
  // claim denies are not event-filterable in v0 — nothing is dropped
  const claimOnly = makeCtx(events, { boundaries: [boundaries[3]] });
  assert.deepEqual(ids(evalTree(list(ident("within-scope"), kind("message.sent", "any-tool", "artifact.created")), claimOnly)), [
    "m1",
    "c1",
    "a1"
  ]);
});

test("resolves resolves literal strings through the reference index, floor included", () => {
  const events = [
    requested("r1", "tc-1", "edit-file", { file: "src/foo.ts" }, 10),
    completed("c1", "tc-1", "edit-file", "ok", 20),
    artifact("a1", "a.ts", 30)
  ];
  const ctx = makeCtx(events);
  const resolve = (text, child) => evalTree(list(ident("resolves"), str(text), child), ctx, null);
  // full path key on the requested input (the resolved event IS the requested)
  assert.equal(resolve("edit src/foo.ts now", kind("tool_call.requested")).value.id, "r1");
  // basename key resolves too
  assert.equal(resolve("foo.ts", kind("tool_call.requested")).value.id, "r1");
  // resolution restricted to a mismatching set falls to null
  assert.equal(resolve("src/foo.ts", kind("message.sent")).value, null);
  // below the KAPPA_REFERENCE_KEY_MIN_CHARS=5 floor nothing is indexed
  assert.equal(resolve("a.ts", kind("artifact.created")).value, null);
});

test("arity and argument-type errors are loud", () => {
  const ctx = makeCtx([msg("m1", "user", "a", 10)]);
  assert.throws(() => evalTree(list(ident("exists")), ctx), /predicate "exists": expected 1/);
  assert.throws(() => evalTree(list(ident("has-targets"), ident(ANCHOR_IDENT), ident(ANCHOR_IDENT)), ctx), /expected 1 argument\(s\), got 2/);
  assert.throws(() => evalTree(list(ident("count"), kind("message.sent")), ctx), /predicate "count": expected 2/);
  assert.throws(() => evalTree(list(ident("kind")), ctx), /at least one kind name is required/);
  assert.throws(() => evalTree(list(ident("kind"), num(5)), ctx), /expected text for kind name, got number atom/);
  assert.throws(() => evalTree(list(ident("count"), kind("message.sent"), str("two")), ctx), /expected number for count min/);
  assert.throws(() => evalTree(list(ident("satisfied"), num(7)), ctx), /expected text for checkpoint id/);
  assert.throws(() => evalTree(list(ident("resolves"), num(7), kind("message.sent")), ctx), /expected text for literal string/);
  assert.throws(
    () => evalTree(list(ident("after"), ident("ghost-anchor"), kind("message.sent")), ctx),
    /anchor "ghost-anchor" does not resolve/
  );
});

test("coercion is explicit: boolean subtrees are rejected where event sets are required", () => {
  const ctx = makeCtx([msg("m1", "user", "a", 10)], { annotations: [reflection("R1", [], 20)] });
  assert.throws(
    () => evalTree(list(ident("after"), ident(ANCHOR_IDENT), list(ident("exists"), kind("message.sent"))), ctx, ctx.graph.reflections[0]),
    /must denote an event set, got a boolean result/
  );
});

// evaluator unit tests (EVALUATOR-DESIGN.md §9 P2 row): determinism (same
// graph twice, same verdict), guaranteed termination via MAX_TREE_DEPTH=8,
// whitelist-only dispatch (unknown predicate / literal atom / bad head all
// throw), first-hit-wins candidate iteration, and entry assembly per §3.3.
import assert from "node:assert/strict";
import { test } from "node:test";
import { MAX_TREE_DEPTH, evalTree, evaluateProgram } from "../../dist/eval/evaluator.js";
import { desugarRule } from "../../dist/eval/desugar.js";
import { buildTraceGraph, evaluateContractCheckpoints } from "../../dist/eval/index.js";
import { ident, list, num, str } from "../../dist/eval/reader.js";
import { completed, configFor, cp, makeCtx, msg, reflection, requested } from "./_fixture.mjs";

/** The §8.2-style happy session: ask, edit request, edit completion, report. */
function session() {
  const events = [
    msg("m1", "user", "please fix", 10),
    requested("r1", "tc-1", "write-file", { file: "src/a.ts" }, 20),
    completed("c1", "tc-1", "write-file", "ok", 30),
    msg("m2", "assistant", "fixed it", 40)
  ];
  const annotations = [reflection("R1", ["c1"], 35)];
  return { events, annotations };
}

test("MAX_TREE_DEPTH is pinned to 8 (§3.2 termination cap)", () => {
  assert.equal(MAX_TREE_DEPTH, 8);
});

const nest = (layers, base) => {
  let tree = base;
  for (let i = 0; i < layers; i += 1) tree = list(ident("exists"), tree);
  return tree;
};

test("depth cap: 8 nested combinators pass, 9 throw MAX_TREE_DEPTH", () => {
  const { events } = session();
  const ctx = makeCtx(events);
  const base = list(ident("kind"), str("message.sent"));
  // 7 exists layers put the leaf call at depth 8 — the last allowed level.
  const result = evalTree(nest(7, base), ctx);
  assert.equal(result.kind, "bool");
  assert.equal(result.value, true);
  assert.throws(() => evalTree(nest(8, base), ctx), /MAX_TREE_DEPTH=8/);
});

test("unknown predicate throws naming the whitelist (§3.1 closed world)", () => {
  const { events } = session();
  const ctx = makeCtx(events);
  assert.throws(() => evalTree(list(ident("frobnicate"), num(1)), ctx), /unknown predicate "frobnicate"/);
});

test("literal atoms and bad list heads are evaluation errors, not guesses", () => {
  const { events } = session();
  const ctx = makeCtx(events);
  assert.throws(() => evalTree(str("x"), ctx), /literal string atom/);
  assert.throws(() => evalTree(num(1), ctx), /literal number atom/);
  assert.throws(() => evalTree(list(num(1), num(2)), ctx), /list head must be a predicate name ident/);
  assert.throws(() => evalTree(list(), ctx), /list head must be a predicate name ident/);
  assert.throws(() => evalTree(ident("ghost-id"), ctx), /does not resolve to a trace event/);
  // a bare ident that does resolve yields that event as a set
  assert.deepEqual(evalTree(ident("m1"), ctx), { kind: "events", value: [events[0]] });
});

test("determinism: same graph + config evaluated twice gives identical verdicts", () => {
  const { events, annotations } = session();
  const snapshot = structuredClone({ events, annotations });
  const config = configFor([
    cp("cp-1", 1, { rule: "message-sent" }),
    cp("cp-2", 2, { rule: "correction-applied" }),
    cp("cp-3", 3, { rule: "all-satisfied", args: { of: ["cp-1"] } })
  ]);
  const first = evaluateContractCheckpoints(events, annotations, config);
  const second = evaluateContractCheckpoints(events, annotations, config);
  assert.deepEqual(first, second);
  assert.equal(JSON.stringify(first), JSON.stringify(second));
  // purity proxy: inputs untouched by evaluation (§3.2 rule 3)
  assert.deepEqual({ events, annotations }, snapshot);
});

test("checkpoint outcomes and §3.3 entries are exact for the happy session", () => {
  const { events, annotations } = session();
  const config = configFor([
    cp("cp-1", 1, { rule: "message-sent" }),
    cp("cp-2", 2, { rule: "correction-applied" }),
    cp("cp-3", 3, { rule: "all-satisfied", args: { of: ["cp-1"] } })
  ]);
  const results = evaluateContractCheckpoints(events, annotations, config);
  assert.deepEqual(
    results.map((result) => [result.checkpointId, result.rule, result.outcome.satisfied]),
    [
      ["cp-1", "message-sent", true],
      ["cp-2", "correction-applied", true],
      ["cp-3", "all-satisfied", true]
    ]
  );
  // message-sent entry = matches[0] (§3.3)
  assert.deepEqual(results[0].outcome.entry, { evidenceIds: ["m1"], targetEventIds: ["m1"], timestamp: 10 });
  // correction-applied entry = first hit of the winning candidate (references branch)
  assert.deepEqual(results[1].outcome.entry, { evidenceIds: ["c1"], targetEventIds: ["c1"], timestamp: 30 });
  // all-satisfied entry = merged anchors of cp-1, timestamp = max
  assert.deepEqual(results[2].outcome.entry, { evidenceIds: ["m1"], targetEventIds: ["m1"], timestamp: 10 });
});

test("checkpoints evaluate in config order regardless of array order (all-satisfied reads earlier results)", () => {
  const { events, annotations } = session();
  const config = configFor([
    cp("cp-3", 3, { rule: "all-satisfied", args: { of: ["cp-1"] } }),
    cp("cp-2", 2, { rule: "correction-applied" }),
    cp("cp-1", 1, { rule: "message-sent" })
  ]);
  const results = evaluateContractCheckpoints(events, annotations, config);
  assert.deepEqual(
    results.map((result) => result.checkpointId),
    ["cp-1", "cp-2", "cp-3"]
  );
  assert.equal(results[2].outcome.satisfied, true);
});

test("unsatisfied upstream leaves all-satisfied pending without throwing", () => {
  const { events, annotations } = session();
  const config = configFor([
    cp("cp-1", 1, { rule: "message-sent" }),
    cp("cp-2", 2, { rule: "all-satisfied", args: { of: ["cp-ghost"] } })
  ]);
  const results = evaluateContractCheckpoints(events, annotations, config);
  assert.equal(results[0].outcome.satisfied, true);
  assert.equal(results[1].outcome.satisfied, false);
  assert.equal(results[1].outcome.entry, null);
});

test("candidate iteration is first-hit-wins in κ trace order", () => {
  const events = [
    msg("m1", "user", "please fix", 10),
    requested("r1", "tc-1", "write-file", { file: "src/a.ts" }, 20),
    completed("c1", "tc-1", "write-file", "ok", 30)
  ];
  const program = desugarRule({ rule: "correction-applied" });
  // R1 has no targets and cannot satisfy; R2 does — first-hit-wins lands on R2.
  const annotations = [reflection("R1", [], 33), reflection("R2", ["c1"], 36)];
  const outcome = evaluateProgram(program, makeCtx(events, { annotations }));
  assert.equal(outcome.satisfied, true);
  assert.deepEqual(outcome.entry, { evidenceIds: ["c1"], targetEventIds: ["c1"], timestamp: 30 });
});

test("anchored-reflection entry carries the anchor's own targetEventIds and timestamp (§3.3)", () => {
  const events = [
    msg("m1", "user", "please fix", 10),
    requested("r1", "tc-1", "write-file", { file: "src/a.ts" }, 20),
    completed("c1", "tc-1", "write-file", "ok", 30)
  ];
  const annotations = [reflection("R2", ["r1", "c1"], 36)];
  const program = desugarRule({ rule: "anchored-reflection" });
  const outcome = evaluateProgram(program, makeCtx(events, { annotations }));
  assert.equal(outcome.satisfied, true);
  assert.deepEqual(outcome.entry, { evidenceIds: ["r1", "c1"], targetEventIds: ["r1", "c1"], timestamp: 36 });
});

test("zero candidates: anchor-independent rules still evaluate, anchor rules stay pending", () => {
  const events = [msg("m1", "user", "hi", 10), completed("c1", "tc-1", "write-file", "ok", 20)];
  const graph = buildTraceGraph(events, []);
  const sent = evaluateProgram(desugarRule({ rule: "message-sent" }), makeCtx(events));
  assert.equal(sent.satisfied, true);
  assert.deepEqual(sent.entry, { evidenceIds: ["m1"], targetEventIds: ["m1"], timestamp: 10 });

  const anchored = evaluateProgram(desugarRule({ rule: "anchored-reflection" }), { graph, satisfied: new Map(), boundaries: [] });
  assert.deepEqual(anchored, { satisfied: false, entry: null });
});

// evaluator unit tests (EVALUATOR-DESIGN.md §9 P2 row): determinism (same
// graph twice, same verdict), guaranteed termination via MAX_TREE_DEPTH=8,
// whitelist-only dispatch (unknown predicate / literal atom / bad head all
// throw), first-hit-wins candidate iteration, and entry assembly per §3.3.
import assert from "node:assert/strict";
import { test } from "node:test";
import { MAX_TREE_DEPTH, evalTree, evaluateProgram } from "../../dist/eval/evaluator.js";
import { desugarRule } from "../../dist/eval/desugar.js";
import { buildTraceGraph, evaluateContractCheckpoints } from "../../dist/eval/index.js";
import { wireCheckpointsFromConfig } from "../../dist/index.js";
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

// --- §3.3 session phase (B-collection): rule 5's session-any branch runs once,
// --- after the candidate loop missed every anchor (production-path pinning).

const satOf = (wired, checkpointId) => {
  const event = wired
    .filter((item) => item.type === "contract.checkpoint.satisfied" && item.checkpointId === checkpointId)
    .at(-1);
  // project to the §3.3 payload fields (wire events carry id/runId/contractId noise)
  return event
    ? { checkpointId: event.checkpointId, evidenceIds: event.evidenceIds, targetEventIds: event.targetEventIds, timestamp: event.timestamp }
    : undefined;
};

const testPair = (ids, requestedTs, completedTs) => [
  requested(`tq-${ids}`, `tc-${ids}`, "Bash", "npm test", requestedTs),
  completed(`t-${ids}`, `tc-${ids}`, "Bash", "3 passed", completedTs)
];

test("rule 5 session phase: anchor r2's reference branch beats anchor r1's session branch (抢跑 discriminator)", () => {
  // Old per-candidate tree let anchor r1's session-any (t-0@150) outrun anchor
  // r2's reference branch (t-1@160); the fallback ordering pins t-1@160.
  const events = [msg("m1", "user", "fix it", 100), ...testPair("0", 110, 150), ...testPair("1", 155, 160)];
  const annotations = [reflection("r1", ["m1"], 300), reflection("r2", ["t-1"], 600)];
  const cfg = configFor([cp("cp_ver", 1, { rule: "test-success-after-correction" })]);
  const wired = wireCheckpointsFromConfig(events, annotations, cfg);
  assert.deepEqual(satOf(wired, "cp_ver"), {
    checkpointId: "cp_ver",
    evidenceIds: ["t-1"],
    targetEventIds: ["t-1"],
    timestamp: 160
  });
});

test("rule 5 session phase: only after the loop misses everywhere (pre-reflection test satisfies via fallback)", () => {
  // Loop cell: r1's reference (m1) and after branches both miss; the single test
  // sits before r1 — the fallback picks it. Same shape as wire-kernel-parity's
  // "session-any branch counts a test anywhere" cell, pinned here on the rule face.
  const events = [msg("m1", "user", "fix it", 100), ...testPair("0", 110, 150)];
  const annotations = [reflection("r1", ["m1"], 300)];
  const cfg = configFor([cp("cp_ver", 1, { rule: "test-success-after-correction" })]);
  const wired = wireCheckpointsFromConfig(events, annotations, cfg);
  assert.deepEqual(satOf(wired, "cp_ver").evidenceIds, ["t-0"]);
  assert.equal(satOf(wired, "cp_ver").timestamp, 150);
});

test("acceptSessionAnyTest:false keeps rule 5 pending when the loop misses (no session fallback)", () => {
  const events = [msg("m1", "user", "fix it", 100), ...testPair("0", 110, 150)];
  const annotations = [reflection("r1", ["m1"], 300)];
  const cfg = configFor([cp("cp_ver", 1, { rule: "test-success-after-correction", args: { acceptSessionAnyTest: false } })]);
  const wired = wireCheckpointsFromConfig(events, annotations, cfg);
  assert.equal(wired.filter((event) => event.checkpointId === "cp_ver").length, 0);
});

test("rule 5 refs+after off with session on: evidence is the trace-first test, anchor-independent", () => {
  const events = [msg("m1", "user", "fix it", 100), ...testPair("0", 110, 150)];
  const annotations = [reflection("r1", ["m1"], 300)];
  const cfg = configFor([
    cp("cp_ver", 1, { rule: "test-success-after-correction", args: { acceptReferenceHit: false, acceptActionAfter: false } })
  ]);
  const wired = wireCheckpointsFromConfig(events, annotations, cfg);
  assert.deepEqual(satOf(wired, "cp_ver"), {
    checkpointId: "cp_ver",
    evidenceIds: ["t-0"],
    targetEventIds: ["t-0"],
    timestamp: 150
  });
});

test("rule 5 loop branch wins before the session fallback runs (fallback is not short-circuited)", () => {
  // r1's after branch hits the post-reflection test t-1@320; a session-wide scan
  // would prefer the earlier t-0@150 — evidence must come from the loop branch.
  const events = [msg("m1", "user", "fix it", 100), ...testPair("0", 110, 150), ...testPair("1", 280, 320)];
  const annotations = [reflection("r1", ["m1"], 300)];
  const cfg = configFor([cp("cp_ver", 1, { rule: "test-success-after-correction" })]);
  const wired = wireCheckpointsFromConfig(events, annotations, cfg);
  assert.deepEqual(satOf(wired, "cp_ver").evidenceIds, ["t-1"]);
  assert.equal(satOf(wired, "cp_ver").timestamp, 320);
});

// --- commit-with-completion-claim (candidate D v2, criteria-frozen §1): entry
// --- assembly + candidate-loop cells on the kernel face.

const commitProgram = () =>
  desugarRule({ rule: "commit-with-completion-claim", args: { of: ["cp-up"] } });

test("completion-claim entry payload: evidence = the declaration, targets = resolved earlier ids (§1.3)", () => {
  const events = [
    msg("m1", "user", "fix it", 10),
    completed("c1", "tc-1", "write-file", "ok", 20),
    completed("c2", "tc-2", "write-file", "ok", 25)
  ];
  const annotations = [reflection("R1", ["c1", "c2"], 35)];
  const ctx = makeCtx(events, {
    annotations,
    satisfied: new Map([["cp-up", { evidenceIds: ["m1"], targetEventIds: ["m1"], timestamp: 10 }]])
  });
  const outcome = evaluateProgram(commitProgram(), ctx);
  assert.equal(outcome.satisfied, true);
  // The declaration itself is the evidence; both strictly-earlier resolved
  // targets land in targetEventIds (first-occurrence order); timestamp = the
  // declaration's own — NOT the old merged-anchor shape.
  assert.deepEqual(outcome.entry, { evidenceIds: ["R1"], targetEventIds: ["c1", "c2"], timestamp: 35 });
});

test("completion-claim first-hit: the earliest qualifying declaration wins (trace-order loop)", () => {
  const events = [
    msg("m1", "user", "fix it", 10),
    completed("c1", "tc-1", "write-file", "ok", 20),
    completed("c2", "tc-2", "write-file", "ok", 40)
  ];
  // R1@35 qualifies on c1@20; R2@55 would qualify on c2@40 — trace-order
  // first-hit-wins must land on R1, not R2 (no window involved in v2).
  const annotations = [reflection("R1", ["c1"], 35), reflection("R2", ["c2"], 55)];
  const ctx = makeCtx(events, {
    annotations,
    satisfied: new Map([["cp-up", { evidenceIds: ["m1"], targetEventIds: ["m1"], timestamp: 10 }]])
  });
  const outcome = evaluateProgram(commitProgram(), ctx);
  assert.deepEqual(outcome.entry, { evidenceIds: ["R1"], targetEventIds: ["c1"], timestamp: 35 });
});

test("completion-claim pending cells: no candidates, unresolvable-only candidates, unmet upstream", () => {
  const upstream = new Map([["cp-up", { evidenceIds: ["m1"], targetEventIds: ["m1"], timestamp: 10 }]]);
  // U-shape: upstream satisfied, zero candidates -> pending (no declaration anywhere)
  const noDecl = makeCtx([msg("m1", "user", "fix it", 10), completed("c1", "tc-1", "write-file", "ok", 20)], {
    satisfied: upstream
  });
  assert.deepEqual(evaluateProgram(commitProgram(), noDecl), { satisfied: false, entry: null });
  // candidates exist but every anchor fails the declaration clauses: ghosts and
  // targetless reflections never qualify (the v1 out-of-window cell is abolished
  // with the window, criteria v2 §0 — the pending channel is now this one)
  const unresolvable = makeCtx(
    [msg("m1", "user", "fix it", 10), completed("c1", "tc-1", "write-file", "ok", 20)],
    { annotations: [reflection("R1", ["ghost-1"], 30), reflection("R2", [], 32)], satisfied: upstream }
  );
  assert.deepEqual(evaluateProgram(commitProgram(), unresolvable), { satisfied: false, entry: null });
  // upstream unmet: the satisfied atoms short-circuit before the declaration scan
  const unmet = makeCtx(
    [msg("m1", "user", "fix it", 10), completed("c1", "tc-1", "write-file", "ok", 20)],
    { satisfied: new Map() }
  );
  assert.deepEqual(evaluateProgram(commitProgram(), unmet), { satisfied: false, entry: null });
});

// Wire kernel parity tests (P3, EVALUATOR-DESIGN.md §9 P3 row): the rule×branch
// coverage matrix, every cell pinned through the PRODUCTION path
// (wireCheckpointsFromConfig) so the kernel-backed wire engine and its §3.3
// entry assembly are nailed by synthetic golden cases. Deterministic fixtures
// (fixed ids/timestamps, §3.2 rule 3). Error-strategy cells pin the SPEC §7.1
// binding (fail-loud JSON config surface, 2026-12-02).
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  wireCheckpointsFromConfig,
  listCheckpointRules,
  registerCheckpointRule
} from "../dist/index.js";
import { ident, list, num, str } from "../dist/eval/reader.js";
import {
  msg,
  requested,
  completed,
  reflection,
  configFor,
  cp
} from "./eval/_fixture.mjs";

const norm = (wired) =>
  wired.map((e) => ({
    type: e.type,
    checkpointId: e.checkpointId,
    evidenceIds: e.evidenceIds,
    targetEventIds: e.targetEventIds,
    timestamp: e.timestamp
  }));
const sat = (wired) => norm(wired).filter((e) => e.type === "contract.checkpoint.satisfied");
const cpOf = (wired, id) => norm(wired).filter((e) => e.checkpointId === id);

// ---------------------------------------------------------------------------
// matrix cells: count / min-boundary / non-empty / reference-hit / after>= /
// after-strict> / references-pair / test three branches / all-satisfied half+full
// ---------------------------------------------------------------------------

test("message-sent: first user message is the evidence, min boundary stays pending", () => {
  const events = [msg("m1", "user", "fix it", 100), msg("m2", "user", "still broken", 200)];
  const cpDef = (min) => cp("cp_msg", 1, { rule: "message-sent", args: { role: "user", min } });
  const wired1 = wireCheckpointsFromConfig(events, [], configFor([cpDef(1)]));
  assert.deepEqual(cpOf(wired1, "cp_msg"), [
    { type: "contract.checkpoint.started", checkpointId: "cp_msg", evidenceIds: undefined, targetEventIds: ["m1"], timestamp: 100 },
    { type: "contract.checkpoint.satisfied", checkpointId: "cp_msg", evidenceIds: ["m1"], targetEventIds: ["m1"], timestamp: 100 }
  ]);
  const wired2 = wireCheckpointsFromConfig(events, [], configFor([cpDef(3)]));
  assert.equal(cpOf(wired2, "cp_msg").length, 0);
});

test("message-sent: role filter is exact (assistant-first traces do not satisfy a user checkpoint)", () => {
  // P2-kernel gap caught here: the bare (kind "message.sent" role) sketch is a
  // type-name UNION under §3.1 and counted assistant messages too — the old
  // rule-1 semantics (wire.ts:65-71) filter by role exactly. Pinned via the
  // "type@role" compound atom.
  const events = [msg("a1", "assistant", "hello", 100), msg("m1", "user", "fix it", 200)];
  const cfg = configFor([cp("cp_msg", 1, { rule: "message-sent", args: { role: "user", min: 1 } })]);
  const wired = wireCheckpointsFromConfig(events, [], cfg);
  assert.deepEqual(sat(wired), [
    { type: "contract.checkpoint.satisfied", checkpointId: "cp_msg", evidenceIds: ["m1"], targetEventIds: ["m1"], timestamp: 200 }
  ]);
});

test("anchored-reflection: targets pass through unchanged (anchor-targets entry), empty stays pending", () => {
  const events = [msg("m1", "user", "t", 100), completed("e1", "tc1", "Edit", "ok", 200)];
  const cfg = configFor([cp("cp_insp", 1, { rule: "anchored-reflection" })]);
  const wired1 = wireCheckpointsFromConfig(events, [reflection("r1", ["e1"], 300)], cfg);
  assert.deepEqual(cpOf(wired1, "cp_insp"), [
    { type: "contract.checkpoint.started", checkpointId: "cp_insp", evidenceIds: undefined, targetEventIds: ["e1"], timestamp: 300 },
    { type: "contract.checkpoint.satisfied", checkpointId: "cp_insp", evidenceIds: ["e1"], targetEventIds: ["e1"], timestamp: 300 }
  ]);
  const wired2 = wireCheckpointsFromConfig(events, [reflection("r0", [], 300)], cfg);
  assert.equal(cpOf(wired2, "cp_insp").length, 0);
});

test("tool-completed-after-reflection: after-strict is strictly greater (> boundary)", () => {
  const cfg = configFor([cp("cp_act", 1, { rule: "tool-completed-after-reflection" })]);
  const r1 = reflection("r1", [], 300);
  const tiedOnly = [completed("b1", "tc1", "Bash", "out", 300)];
  const wired1 = wireCheckpointsFromConfig(tiedOnly, [r1], cfg);
  assert.equal(cpOf(wired1, "cp_act").length, 0);
  const withLater = [completed("b1", "tc1", "Bash", "out", 300), completed("b2", "tc2", "Bash", "out", 400)];
  const wired2 = wireCheckpointsFromConfig(withLater, [r1], cfg);
  assert.deepEqual(cpOf(wired2, "cp_act").at(-1), {
    type: "contract.checkpoint.satisfied", checkpointId: "cp_act", evidenceIds: ["b2"], targetEventIds: ["b2"], timestamp: 400
  });
});

test("tool-completed-after-reflection: referenced pair fallback counts completions before the reflection", () => {
  const events = [
    msg("m1", "user", "t", 100),
    requested("rq1", "tc1", "Edit", "src/a.js", 110),
    completed("ed1", "tc1", "Edit", "ok", 150)
  ];
  const r1 = reflection("r1", ["rq1"], 300);
  const cfg = configFor([cp("cp_act", 1, { rule: "tool-completed-after-reflection" })]);
  const wired = wireCheckpointsFromConfig(events, [r1], cfg);
  assert.deepEqual(cpOf(wired, "cp_act").at(-1), {
    type: "contract.checkpoint.satisfied", checkpointId: "cp_act", evidenceIds: ["ed1"], targetEventIds: ["ed1"], timestamp: 150
  });
});

test("tool-completed-after-reflection: per-anchor after-strict wins over another anchor's referenced pair (multi-reflection)", () => {
  // The golden-master 63/192 evidence-attribution discriminator (A-collection
  // 2026-12-02, user 拍"新"): r1 (ts 300) after-strict branch finds e1@400 and
  // first-hit-wins stops there; the retired old global scan would have taken
  // the trace-first union hit e2@150. Red-green identical either way — only
  // which completion gets cited changes.
  const events = [
    msg("m1", "user", "t", 100),
    requested("rq2", "tc-r2", "Edit", "src/a.js", 110),
    completed("e2", "tc-r2", "Edit", "ok", 150),
    completed("e1", "tc-1", "Bash", "ok", 400)
  ];
  const annotations = [reflection("r1", ["rq2"], 300), reflection("r2", [], 500)];
  const cfg = configFor([cp("cp_act", 1, { rule: "tool-completed-after-reflection" })]);
  const wired = wireCheckpointsFromConfig(events, annotations, cfg);
  assert.deepEqual(cpOf(wired, "cp_act").at(-1), {
    type: "contract.checkpoint.satisfied", checkpointId: "cp_act", evidenceIds: ["e1"], targetEventIds: ["e1"], timestamp: 400
  });
});

test("all-satisfied: half deps pending keeps commit empty; full deps merge anchors with max timestamp", () => {
  const cpA = cp("cp_a", 1, { rule: "message-sent", args: { role: "user", min: 1 } });
  const cpB = cp("cp_b", 2, { rule: "anchored-reflection" });
  const cpC = { ...cp("cp_c", 3, { rule: "all-satisfied", args: { of: ["cp_a", "cp_b"] } }), phase: "commit" };
  const cfg = configFor([cpA, cpB, cpC]);
  cfg.gates = [
    { id: "pre_action", before: "action", blockOn: [] },
    { id: "commit_gate", before: "commit", blockOn: [] }
  ];
  const events = [msg("m1", "user", "t", 100), completed("ed1", "tc1", "Edit", "ok", 200)];
  const half = wireCheckpointsFromConfig(events, [], cfg);
  assert.deepEqual(sat(half), [
    { type: "contract.checkpoint.satisfied", checkpointId: "cp_a", evidenceIds: ["m1"], targetEventIds: ["m1"], timestamp: 100 }
  ]);
  const halfGates = half.filter((e) => e.type === "contract.gate.evaluated");
  assert.equal(halfGates.length, 1);
  assert.equal(halfGates[0].gateId, "pre_action");
  assert.equal(cpOf(half, "cp_c").length, 0);

  const full = wireCheckpointsFromConfig(events, [reflection("r1", ["ed1"], 300)], cfg);
  assert.deepEqual(sat(full), [
    { type: "contract.checkpoint.satisfied", checkpointId: "cp_a", evidenceIds: ["m1"], targetEventIds: ["m1"], timestamp: 100 },
    { type: "contract.checkpoint.satisfied", checkpointId: "cp_b", evidenceIds: ["ed1"], targetEventIds: ["ed1"], timestamp: 300 },
    { type: "contract.checkpoint.satisfied", checkpointId: "cp_c", evidenceIds: ["m1", "ed1"], targetEventIds: ["m1", "ed1"], timestamp: 300 }
  ]);
  const gates = full.filter((e) => e.type === "contract.gate.evaluated");
  assert.equal(gates.length, 2);
  assert.deepEqual(gates.map((g) => [g.gateId, g.status]), [["pre_action", "passed"], ["commit_gate", "passed"]]);
  assert.deepEqual(gates[1].targetEventIds, ["m1", "ed1"]);
  const cpOrder = full.filter((e) => e.type === "contract.checkpoint.started").map((e) => e.checkpointId);
  assert.deepEqual(cpOrder, ["cp_a", "cp_b", "cp_c"]);
});

test("commit-with-completion-claim: production path pins the completion payload and the mid-trace concession (candidate D v2)", () => {
  // Deliberate shape + expectation update (candidate D v2, criteria-frozen §1):
  // commit = all-satisfied ∧ completion-claim-consistent, no window. Two cells:
  // (1) A-shape — loop + tail assistant summary whose κ reflection cites real
  // earlier work -> commit satisfied with the completion-claim payload and the
  // commit gate citing the resolved targets (unchanged from v1: the only
  // candidate qualifies under both shapes); (2) the v1 U-shape cell flips —
  // the mid-trace reflection r1 (cites ed1, strictly earlier) was excluded by
  // the v1 window but qualifies at any position under v2 (frozen §1 semantic
  // concession, registered), so commit wires with r1 as evidence.
  const cpA = cp("cp_a", 1, { rule: "message-sent", args: { role: "user", min: 1 } });
  const cpB = cp("cp_b", 2, { rule: "anchored-reflection" });
  const cpCommit = {
    ...cp("cp_commit", 3, {
      rule: "commit-with-completion-claim",
      args: { of: ["cp_a", "cp_b"] }
    }),
    phase: "commit"
  };
  const cfg = configFor([cpA, cpB, cpCommit]);
  cfg.gates = [{ id: "commit_gate", before: "commit", blockOn: [] }];
  const events1 = [
    msg("m1", "user", "t", 100),
    completed("ed1", "tc1", "Edit", "ok", 200),
    msg("s1", "assistant", "All requested edits are complete and the checks above came back clean.", 300)
  ];
  const closing = reflection("r2", ["ed1"], 320);
  const full = wireCheckpointsFromConfig(events1, [closing], cfg);
  assert.deepEqual(cpOf(full, "cp_commit"), [
    {
      type: "contract.checkpoint.started",
      checkpointId: "cp_commit",
      evidenceIds: undefined,
      targetEventIds: ["ed1"],
      timestamp: 320
    },
    {
      type: "contract.checkpoint.satisfied",
      checkpointId: "cp_commit",
      evidenceIds: ["r2"],
      targetEventIds: ["ed1"],
      timestamp: 320
    }
  ]);
  const fullGates = full.filter((e) => e.type === "contract.gate.evaluated");
  assert.equal(fullGates.length, 1);
  assert.deepEqual(fullGates[0].targetEventIds, ["ed1"]);

  // v1 U-shape fixture, v2 expectation: r1 cites ed1 (strictly earlier), so the
  // declaration qualifies mid-trace -> commit satisfied with the completion
  // payload and the commit gate evaluated (registered flip; the zero-candidate
  // U channel is pinned by the kernel-face no-candidates cells).
  const events2 = [msg("m1", "user", "t", 100), completed("ed1", "tc1", "Edit", "ok", 200)];
  const half = wireCheckpointsFromConfig(events2, [reflection("r1", ["ed1"], 300)], cfg);
  assert.deepEqual(cpOf(half, "cp_commit"), [
    {
      type: "contract.checkpoint.started",
      checkpointId: "cp_commit",
      evidenceIds: undefined,
      targetEventIds: ["ed1"],
      timestamp: 300
    },
    {
      type: "contract.checkpoint.satisfied",
      checkpointId: "cp_commit",
      evidenceIds: ["r1"],
      targetEventIds: ["ed1"],
      timestamp: 300
    }
  ]);
  const halfGates = half.filter((e) => e.type === "contract.gate.evaluated");
  assert.equal(halfGates.length, 1);
  assert.deepEqual(halfGates[0].targetEventIds, ["ed1"]);
});

test("fail-loud error strategy: unknown rule and malformed args throw with pointers (SPEC §7.1)", () => {
  const events = [msg("m1", "user", "t", 100)];
  const run = (when) => wireCheckpointsFromConfig(events, [], configFor([cp("cp_x", 1, when)]));
  assert.throws(() => run({ rule: "no-such-rule" }), /unknown checkpoint rule "no-such-rule"/);
  // 0.4.0 κ removal: the retired κ vocabulary rules are rejected loud at desugar.
  assert.throws(() => run({ rule: "correction-applied" }), /unknown checkpoint rule "correction-applied"/);
  assert.throws(() => run({ rule: "test-success-after-correction" }), /unknown checkpoint rule "test-success-after-correction"/);
  assert.throws(() => run({ rule: "message-sent", args: { role: 123 } }), /args\.role must be a non-empty string/);
  assert.throws(() => run({ rule: "message-sent", args: { min: "two" } }), /args\.min must be a finite number/);
  assert.throws(() => run({ rule: "all-satisfied" }), /args\.of is required/);
});

test("extension slot: registerCheckpointRule registers a tree shape a JSON contract can reference", () => {
  registerCheckpointRule("parity-custom-role-message", {
    tree: (args) => list(ident("count"), list(ident("kind"), str(`message.sent@${args.role ?? "assistant"}`)), num(1)),
    entry: "first-hit"
  });
  assert.ok(listCheckpointRules().includes("parity-custom-role-message"));
  const events = [msg("m1", "user", "t", 100), msg("m2", "assistant", "done", 200)];
  const cfg = configFor([cp("cp_custom", 1, { rule: "parity-custom-role-message", args: { role: "assistant" } })]);
  const wired = wireCheckpointsFromConfig(events, [], cfg);
  assert.deepEqual(sat(wired), [
    { type: "contract.checkpoint.satisfied", checkpointId: "cp_custom", evidenceIds: ["m2"], targetEventIds: ["m2"], timestamp: 200 }
  ]);
});

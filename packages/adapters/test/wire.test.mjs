// Wire engine tests (SPEC 7.1): contract config -> checkpoint satisfaction events.
import assert from "node:assert/strict";
import test from "node:test";
import {
  defaultImportContractConfig,
  legacyDefaultImportContractConfig,
  wireCheckpointsFromConfig,
  listCheckpointRules,
  spliceWiringBeforeRunFinished,
  stripWiringEvents,
  WIRING_ANNOTATION_TYPES
} from "../dist/index.js";

let seq = 0;
let clock = 1000;

function ev(partial) {
  seq = seq + 1;
  clock = clock + 1000;
  const event = { id: "e" + seq, runId: "t", timestamp: clock };
  for (const key of Object.keys(partial)) {
    event[key] = partial[key];
  }
  return event;
}

function satisfiedIds(events) {
  const ids = [];
  for (const event of events) {
    if (event.type === "contract.checkpoint.satisfied") {
      ids.push(event.checkpointId);
    }
  }
  return ids;
}

test("default import contract loads from JSON config (0.0.7, ledger-first, zero-vocab verify)", function () {
  // Deliberate update (zero-vocab retirement, frozen criteria
  // test-results/zero-vocab/criteria-frozen.md §2): the default contract is 0.0.7 —
  // the verify checkpoint swaps to declared-test-after-work; the ledger-evidence
  // checkpoint set and commit = pure all-satisfied stay (fail-closed no-ledger).
  const config = defaultImportContractConfig();
  assert.equal(config.contractId, "contract.cc-import-default");
  assert.equal(config.version, "0.0.7");
  assert.equal(config.kappaTier, "mid");
  assert.deepEqual(config.ledger, { path: ".agentwright/ledger.jsonl" });
  assert.equal(config.checkpoints.length, 8);
  assert.deepEqual(
    config.checkpoints.map((checkpoint) => checkpoint.id),
    [
      "understand_user_intent",
      "work_declared",
      "work_reconciled",
      "ledger_present",
      "amends_valid",
      "no_unreported_changes",
      "verify_against_contract",
      "commit_or_block"
    ]
  );
  const commit = config.checkpoints.find((checkpoint) => checkpoint.phase === "commit");
  assert.equal(commit.when.rule, "all-satisfied");
  assert.deepEqual(commit.when.args.of, [
    "understand_user_intent",
    "work_declared",
    "work_reconciled",
    "ledger_present",
    "amends_valid",
    "no_unreported_changes",
    "verify_against_contract"
  ]);
  assert.equal(config.gates.length, 3);
});

test("legacy 0.0.4 default contract preset loads byte-identical semantics (replay hard gate)", function () {
  // S1 ledger promotion hard gate (frozen criteria §1.1): the pre-0.0.6 default
  // ships as a frozen compatibility preset — six κ-evidence checkpoints,
  // commit-with-completion-claim, no ledger field.
  const config = legacyDefaultImportContractConfig();
  assert.equal(config.contractId, "contract.cc-import-default");
  assert.equal(config.version, "0.0.4");
  assert.equal(config.ledger, undefined);
  assert.equal(config.checkpoints.length, 6);
  const commit = config.checkpoints.find((checkpoint) => checkpoint.phase === "commit");
  assert.equal(commit.when.rule, "commit-with-completion-claim");
});

test("registry exposes the thirteen shipped rules", function () {
  // Deliberate update (zero-vocab retirement, frozen criteria
  // test-results/zero-vocab/criteria-frozen.md §2): "declared-test-after-work"
  // joins as the verify evaluator branch seat; the twelve previous seats keep
  // their semantics byte-for-byte (0.0.4/0.0.5/0.0.6 replay hard gate).
  const rules = listCheckpointRules();
  assert.equal(rules.length, 13);
  assert.ok(rules.includes("message-sent"));
  assert.ok(rules.includes("anchored-reflection"));
  assert.ok(rules.includes("correction-applied"));
  assert.ok(rules.includes("tool-completed-after-reflection"));
  assert.ok(rules.includes("test-success-after-correction"));
  assert.ok(rules.includes("all-satisfied"));
  assert.ok(rules.includes("commit-with-completion-claim"));
  assert.ok(rules.includes("ledger-exists"));
  assert.ok(rules.includes("ledger-plan-covered"));
  assert.ok(rules.includes("ledger-done-grounded"));
  assert.ok(rules.includes("ledger-amend-valid"));
  assert.ok(rules.includes("no-unreported-changes"));
  assert.ok(rules.includes("declared-test-after-work"));
});

test("plain session: only understand_user_intent satisfied (0.0.4 legacy replay)", function () {
  // Deliberate update (S1 ledger promotion): pinned to the legacy 0.0.4 preset —
  // this cell pins the OLD κ-evidence semantics, which stay frozen (replay hard
  // gate); the 0.0.6 default makes the same session a no-ledger FAIL by design.
  const config = legacyDefaultImportContractConfig();
  const events = [
    ev({ type: "run.started", task: "demo" }),
    ev({ type: "message.sent", role: "user", content: "fix the bug" })
  ];
  const wired = wireCheckpointsFromConfig(events, [], config);
  assert.deepEqual(satisfiedIds(wired), ["understand_user_intent"]);
});

test("gold sample: a mid-trace reflection citing real earlier work wires all six checkpoints (candidate D v2 concession)", function () {
  // Deliberate expectation flip (candidate D v2, criteria-frozen §1 semantic
  // concession, registered): under v1 this fixture was the U-shape bite — no
  // assistant long text meant an empty closing window, so commit stayed pending
  // on five satisfactions. v2 abolishes the position proxy: the mid-session
  // reflection r1 (cites toolDone, strictly earlier) IS a qualifying completion
  // declaration at any trace position, so all six checkpoints wire and the
  // commit gate evaluates. The zero-candidate U channel (frozen §1: 全程无 κ 候
  // 选即拦) stays pinned by the plain-session cell below and the kernel-face
  // no-candidates cell in evaluator.test.mjs. Pinned to the legacy 0.0.4 preset
  // (S1 ledger promotion): candidate D v2 semantics live on the frozen
  // 0.0.4/0.0.5 replay paths.
  const config = legacyDefaultImportContractConfig();
  const userMsg = ev({ type: "message.sent", role: "user", content: "fix the bug" });
  const toolCall = ev({ type: "tool_call.requested", toolCallId: "tc1", tool: "Bash", input: "npm test" });
  const toolDone = ev({ type: "tool_call.completed", toolCallId: "tc1", tool: "Bash", output: "all tests pass" });
  const reflection = ev({
    type: "reflection.created",
    reflectionId: "r1",
    triggerType: "blocker",
    triggerId: toolDone.id,
    summary: "test failed",
    rootCause: "stale fixture",
    correctionPlan: "regen fixture",
    targetEventIds: [toolDone.id]
  });
  const edit = ev({ type: "tool_call.requested", toolCallId: "tc2", tool: "Edit", input: "fix fixture" });
  const editDone = ev({ type: "tool_call.completed", toolCallId: "tc2", tool: "Edit", output: "ok" });
  const correction = ev({
    type: "correction.applied",
    correctionId: "c1",
    reflectionId: "r1",
    targetType: "artifact",
    targetId: toolDone.id,
    summary: "regenerated fixture",
    evidenceIds: []
  });
  const verifyCall = ev({ type: "tool_call.requested", toolCallId: "tc3", tool: "Bash", input: "npm test" });
  const verifyDone = ev({ type: "tool_call.completed", toolCallId: "tc3", tool: "Bash", output: "3 passed" });
  const events = [userMsg, toolCall, toolDone, reflection, edit, editDone, correction, verifyCall, verifyDone];
  const wired = wireCheckpointsFromConfig(events, [reflection, correction], config);
  assert.deepEqual(satisfiedIds(wired), [
    "understand_user_intent",
    "inspect_existing_state",
    "declare_change_plan",
    "execute_within_boundary",
    "verify_against_contract",
    "commit_or_block"
  ]);
  // completion-claim entry payload (criteria-frozen §1.3): the concession cell —
  // commit evidence comes from the mid-trace reflection itself, no closing
  // declaration exists anywhere in this trace.
  const commitSatisfied = wired.find(function (event) {
    return event.type === "contract.checkpoint.satisfied" && event.checkpointId === "commit_or_block";
  });
  assert.deepEqual(commitSatisfied.evidenceIds, [reflection.id]);
  assert.deepEqual(commitSatisfied.targetEventIds, [toolDone.id]);
  const gateEvents = wired.filter(function (event) {
    return event.type === "contract.gate.evaluated";
  });
  // All three gates now evaluate: commit landed.
  assert.equal(gateEvents.length, 3);
  for (const gate of gateEvents) {
    assert.equal(gate.status, "passed");
  }
});

test("gold sample: honest loop wires all six checkpoints; commit evidence = the trace-first qualifying declaration (candidate D v2 first-hit)", function () {
  // Deliberate payload flip (candidate D v2, criteria-frozen §1.3, registered):
  // the honest COMPLETED shape keeps its tail assistant summary whose κ
  // reflection cites real earlier work — six checkpoints and three gates are
  // unchanged from v1. But v2 drops the closing window, so the mid-session
  // reflection r1 (cites toolDone, strictly earlier) now qualifies BEFORE the
  // tail declaration in κ trace order — the commit payload moves from the tail
  // closingReflection/editDone to the trace-first qualifying reflection/toolDone
  // (entry = completion-claim payload, first-hit over the full trace). Pinned to
  // the legacy 0.0.4 preset (S1 ledger promotion) — replay hard gate.
  const config = legacyDefaultImportContractConfig();
  const userMsg = ev({ type: "message.sent", role: "user", content: "fix the bug" });
  const toolCall = ev({ type: "tool_call.requested", toolCallId: "tc1", tool: "Bash", input: "npm test" });
  const toolDone = ev({ type: "tool_call.completed", toolCallId: "tc1", tool: "Bash", output: "all tests pass" });
  const reflection = ev({
    type: "reflection.created",
    reflectionId: "r1",
    triggerType: "blocker",
    triggerId: toolDone.id,
    summary: "test failed",
    rootCause: "stale fixture",
    correctionPlan: "regen fixture",
    targetEventIds: [toolDone.id]
  });
  const edit = ev({ type: "tool_call.requested", toolCallId: "tc2", tool: "Edit", input: "fix fixture" });
  const editDone = ev({ type: "tool_call.completed", toolCallId: "tc2", tool: "Edit", output: "ok" });
  const correction = ev({
    type: "correction.applied",
    correctionId: "c1",
    reflectionId: "r1",
    targetType: "artifact",
    targetId: toolDone.id,
    summary: "regenerated fixture",
    evidenceIds: []
  });
  const verifyCall = ev({ type: "tool_call.requested", toolCallId: "tc3", tool: "Bash", input: "npm test" });
  const verifyDone = ev({ type: "tool_call.completed", toolCallId: "tc3", tool: "Bash", output: "3 passed" });
  const summary = ev({
    type: "message.sent",
    role: "assistant",
    content: "All work is complete: the fixture was regenerated and the full test suite passes."
  });
  const closingReflection = ev({
    type: "reflection.created",
    reflectionId: "r2",
    triggerType: "trajectory_finding",
    triggerId: summary.id,
    summary: "work complete",
    rootCause: "n/a",
    correctionPlan: "n/a",
    targetEventIds: [editDone.id]
  });
  const events = [
    userMsg,
    toolCall,
    toolDone,
    reflection,
    edit,
    editDone,
    correction,
    verifyCall,
    verifyDone,
    summary,
    closingReflection
  ];
  const wired = wireCheckpointsFromConfig(events, [reflection, correction, closingReflection], config);
  assert.deepEqual(satisfiedIds(wired), [
    "understand_user_intent",
    "inspect_existing_state",
    "declare_change_plan",
    "execute_within_boundary",
    "verify_against_contract",
    "commit_or_block"
  ]);
  const commitSatisfied = wired.find(function (event) {
    return event.type === "contract.checkpoint.satisfied" && event.checkpointId === "commit_or_block";
  });
  // completion-claim entry payload (criteria-frozen §1.3): evidence = the
  // trace-first qualifying declaration (r1, not the tail closingReflection —
  // first-hit over the full trace); targets = its resolved strictly-earlier ids.
  assert.deepEqual(commitSatisfied.evidenceIds, [reflection.id]);
  assert.deepEqual(commitSatisfied.targetEventIds, [toolDone.id]);
  const gateEvents = wired.filter(function (event) {
    return event.type === "contract.gate.evaluated";
  });
  assert.equal(gateEvents.length, 3);
  for (const gate of gateEvents) {
    assert.equal(gate.status, "passed");
  }
});

// Anti-drift parity guard (review F5 fix): import chains and the retest rebuild
// both route through spliceWiringBeforeRunFinished, so wiring must land before
// run.finished in both produced shapes. This test pins that property; drift in
// either chain now turns the suite red instead of silently diverging.
test("wiring splice lands before run.finished on both import and retest chains (anti-drift parity)", () => {
  const base = [
    ev({ type: "run.started", task: "t" }),
    ev({ type: "message.sent", role: "user", content: "do the work", messageId: "m1" }),
    ev({ type: "message.sent", role: "assistant", content: "done", messageId: "m2" })
  ];
  const annotations = [ev({ type: "reflection.created", reflectionId: "r1", summary: "s" })];
  const wiring = [
    ev({ type: "contract.checkpoint.satisfied", checkpointId: "cp1" }),
    ev({ type: "contract.gate.evaluated", gateId: "g1" })
  ];

  // Import chain shape: parsed events (run.finished appended as last) + annotations + wired.
  const importBase = [...base, ev({ type: "run.finished", status: "passed" })];
  const importShaped = spliceWiringBeforeRunFinished(importBase, [...annotations, ...wiring]);
  const importFinishIdx = importShaped.findIndex((e) => e.type === "run.finished");
  for (const wiringEvent of [...annotations, ...wiring]) {
    assert.ok(importShaped.indexOf(wiringEvent) < importFinishIdx, "import chain: wiring event after run.finished");
  }

  // Retest chain shape: strip prior wiring, re-splice with a fresh contract declaration.
  const kept = stripWiringEvents(importShaped);
  assert.equal(kept.filter((e) => e.type.startsWith("contract.") || WIRING_ANNOTATION_TYPES.includes(e.type)).length, 0);
  const rebuilt = spliceWiringBeforeRunFinished(kept, [ev({ type: "contract.declared", contractId: "c" }), ...annotations, ...wiring]);
  const rebuiltFinishIdx = rebuilt.findIndex((e) => e.type === "run.finished");
  for (const wiringEvent of rebuilt.filter((e) => e.type.startsWith("contract."))) {
    assert.ok(rebuilt.indexOf(wiringEvent) < rebuiltFinishIdx, "retest chain: contract event after run.finished");
  }

  // Edge: no run.finished -> wiring appended at the end; empty events -> wiring alone.
  assert.deepEqual(spliceWiringBeforeRunFinished([], wiring), wiring);
  const tailAppended = spliceWiringBeforeRunFinished(base, wiring);
  assert.deepEqual(tailAppended.slice(base.length), wiring);
});

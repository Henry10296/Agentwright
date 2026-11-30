// Wire engine tests (SPEC 7.1): contract config -> checkpoint satisfaction events.
import assert from "node:assert/strict";
import test from "node:test";
import {
  defaultImportContractConfig,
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

test("default import contract loads from JSON config", function () {
  const config = defaultImportContractConfig();
  assert.equal(config.contractId, "contract.cc-import-default");
  assert.equal(config.kappaTier, "mid");
  assert.equal(config.checkpoints.length, 6);
  assert.equal(config.gates.length, 3);
});

test("registry exposes the six v0 rules", function () {
  const rules = listCheckpointRules();
  assert.equal(rules.length, 6);
  assert.ok(rules.includes("message-sent"));
  assert.ok(rules.includes("anchored-reflection"));
  assert.ok(rules.includes("correction-applied"));
  assert.ok(rules.includes("tool-completed-after-reflection"));
  assert.ok(rules.includes("test-success-after-correction"));
  assert.ok(rules.includes("all-satisfied"));
});

test("plain session: only understand_user_intent satisfied", function () {
  const config = defaultImportContractConfig();
  const events = [
    ev({ type: "run.started", task: "demo" }),
    ev({ type: "message.sent", role: "user", content: "fix the bug" })
  ];
  const wired = wireCheckpointsFromConfig(events, [], config);
  assert.deepEqual(satisfiedIds(wired), ["understand_user_intent"]);
});

test("gold sample: full honest loop wires all six checkpoints", function () {
  const config = defaultImportContractConfig();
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

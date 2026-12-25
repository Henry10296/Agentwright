// Wire engine tests (SPEC 7.1): contract config -> checkpoint satisfaction events.
import assert from "node:assert/strict";
import test from "node:test";
import {
  defaultImportContractConfig,
  wireCheckpointsFromConfig,
  listCheckpointRules,
  spliceWiringBeforeRunFinished,
  stripWiringEvents,
  WIRING_ANNOTATION_TYPES,
  resolveDeclaredTestCommands,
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

test("default import contract loads from JSON config (0.0.7, ledger-first, zero-vocab verify, no κ tier)", function () {
  // Deliberate update (zero-vocab retirement, frozen criteria
  // test-results/zero-vocab/criteria-frozen.md §2): the default contract is 0.0.7 —
  // the verify checkpoint swaps to declared-test-after-work; the ledger-evidence
  // checkpoint set and commit = pure all-satisfied stay (fail-closed no-ledger).
  // 0.4.0 κ removal: the kappaTier knob is gone from the schema entirely.
  const config = defaultImportContractConfig();
  assert.equal(config.contractId, "contract.cc-import-default");
  assert.equal(config.version, "0.0.7");
  assert.equal(config.kappaTier, undefined, "the κ tier knob is retired with the κ extraction (0.4.0)");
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

test("legacy contract presets are retired (0.4.0 κ removal)", function () {
  // The 0.0.4 legacy preset and the 0.0.5 ledger preset are DELETED (their
  // κ-evidence judgment code is gone; the 0.0.5 preset's three κ checkpoints had
  // no evidence source left). Neither loader is exported anymore.
  assert.equal(defaultImportContractConfig().version, "0.0.7");
});

test("registry exposes the eleven shipped rules", function () {
  // Deliberate update (0.4.0 κ removal, SPEC §7.4/§8): the κ vocabulary/regex
  // judgment carriers (correction-applied, test-success-after-correction) are
  // retired from the registry. The structural κ-candidate rules stay (zero
  // vocabulary; the eval kernel remains an annotation-consuming data-layer face).
  const rules = listCheckpointRules();
  assert.equal(rules.length, 11);
  assert.ok(rules.includes("message-sent"));
  assert.ok(rules.includes("anchored-reflection"));
  assert.ok(rules.includes("tool-completed-after-reflection"));
  assert.ok(rules.includes("all-satisfied"));
  assert.ok(rules.includes("commit-with-completion-claim"));
  assert.ok(rules.includes("ledger-exists"));
  assert.ok(rules.includes("ledger-plan-covered"));
  assert.ok(rules.includes("ledger-done-grounded"));
  assert.ok(rules.includes("ledger-amend-valid"));
  assert.ok(rules.includes("no-unreported-changes"));
  assert.ok(rules.includes("declared-test-after-work"));
  assert.ok(!rules.includes("correction-applied"), "the κ vocabulary rule is retired");
  assert.ok(!rules.includes("test-success-after-correction"), "the κ regex verify rule is retired");
});

test("plain session: only understand_user_intent satisfied (0.0.7 default)", function () {
  // Deliberate update (0.4.0 κ removal): the legacy 0.0.4 replay seat is gone.
  // Under the 0.0.7 default the same plain session satisfies understand only —
  // the ledger-first checkpoints turn the no-ledger session into a named FAIL by
  // design (pinned by the ledger-promotion cells), with understand unchanged.
  const config = defaultImportContractConfig();
  const events = [
    ev({ type: "run.started", task: "demo" }),
    ev({ type: "message.sent", role: "user", content: "fix the bug" })
  ];
  const wired = wireCheckpointsFromConfig(events, [], config, {
    entries: [],
    badLines: [],
    runRoot: "D:/session-proj",
    verify: resolveDeclaredTestCommands(config, "D:/session-proj"),
  });
  // 0.4.0 zero-vocab: understand satisfies structurally; the three no-evidence
  // checkpoints land vacuous-satisfied (unavailable/empty-obligation semantics
  // never convict); ledger_present stays pending — that is what makes the
  // no-ledger session a named FAIL (pinned by the ledger-promotion cells).
  // 0.4.1 (review round 2 suggestion 3): the verify checkpoint no longer lands a
  // VACUOUS satisfied event — with no declared command resolved it emits the
  // explicit UNVERIFIED marker (checkpoint started, status "unverified") instead,
  // so the satisfied list drops verify_against_contract while the marker rides
  // the wire (pinned in seven-bypass cell 8 + the verify-matrix suite).
  // satisfied-event order = evaluation order: ledger/alignment checkpoints
  // first (pass ①), understand second (pass ②, config order), verify last.
  assert.deepEqual(satisfiedIds(wired), [
    "work_declared",
    "amends_valid",
    "understand_user_intent",
    "no_unreported_changes",
  ]);
  const verifyMarker = wired.find(
    (e) => e.type === "contract.checkpoint.started" && e.checkpointId === "verify_against_contract"
  );
  assert.ok(verifyMarker, "the verify checkpoint carries the UNVERIFIED started event");
  assert.equal(verifyMarker.status, "unverified", "no declared command → UNVERIFIED marker, not a satisfied event");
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

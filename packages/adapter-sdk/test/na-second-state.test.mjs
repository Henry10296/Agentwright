// na third-state tests (checkpoint not-applicable, REGISTRY_VERSION 4). The
// adjudication semantics are the restricted transcription of the frozen criteria
// file `test-results/na-second-state/criteria-frozen.md` §1/§4 (mtime precedes
// both the simulation and this implementation):
//
//   na = pending (zero κ candidates satisfied) + ALL of:
//     ① zero κ reflection candidates for the checkpoint,
//     ② ≥1 qualified action in the trace — the shared ledger-line criterion
//       (string file_path + write-form payload + completed pair), zero vocabulary,
//     ③ zero contract.violation.raised anywhere in the trace.
//
// Scope this batch: the three candidate-driven pending-type rules (inspect =
// anchored-reflection, declare = correction-applied, execute =
// tool-completed-after-reflection); understand (message-sent) and verify
// (test-success-after-correction) are deliberately out (frozen §1 范围).
//
// commit semantics (frozen §1): the commit aggregation (all-satisfied /
// commit-with-completion-claim) consumes na as a pass — na ≠ pending — so a
// fully satisfied-or-na dependency set lands the commit checkpoint satisfied.
// Any dependency still genuinely pending (e.g. verify with no test events)
// keeps the commit untouched: na eats na, never real pending.
//
// S1 ledger-promotion update (2026-12-21): every cell that used the shipped
// default contract is now pinned to the legacy 0.0.4 preset
// (legacyDefaultImportContractConfig) — na semantics are OLD-contract semantics
// (the three candidate-driven rules live on the frozen 0.0.4/0.0.5 replay paths;
// the 0.0.6 default has no κ-evidence checkpoints, so na never triggers there).
// Zero judgment expectations changed — replay hard gate (frozen criteria §1.1).
//
// Every cell runs the PRODUCTION chain (wireCheckpointsFromConfig → splice →
// TraceRecorder projection → contractGateBlockers), the same chain `aw test
// --contract` and the census replay run. Deterministic fixtures (fixed ids /
// timestamps, §3.2 rule 3).
import assert from "node:assert/strict";
import test from "node:test";

import {
  contractEventFromConfig,
  legacyDefaultImportContractConfig,
  parseContractConfig,
  REGISTRY_VERSION,
  wireCheckpointsFromConfig
} from "../dist/index.js";
import { projectAgentDOM, TraceRecorder } from "../../core/dist/index.js";
import { contractGateBlockers } from "../../report/dist/gate-blockers.js";
import { generateMarkdownReport } from "../../report/dist/index.js";

const RUN = "run-na-test";
let seq = 0;
const ev = (partial) => {
  seq += 1;
  return { id: `n${seq}`, runId: RUN, timestamp: 1_700_000_000_000 + seq * 100, ...partial };
};
const userMsg = () => ev({ type: "message.sent", messageId: `m${seq}`, role: "user", content: "fix the bug" });
/** Qualified action: requested (string file_path + write payload) + completed pair. */
const writePair = (filePath) => {
  const toolCallId = `tc${seq + 1}`;
  return [
    ev({ type: "tool_call.requested", toolCallId, tool: "Write", input: { file_path: filePath, content: "changed\n" } }),
    ev({ type: "tool_call.completed", toolCallId, tool: "Write", output: "ok" })
  ];
};
/** Read-class: file_path without a write payload — structurally NOT a qualified action. */
const readPair = (filePath) => {
  const toolCallId = `tc${seq + 1}`;
  return [
    ev({ type: "tool_call.requested", toolCallId, tool: "Read", input: { file_path: filePath } }),
    ev({ type: "tool_call.completed", toolCallId, tool: "Read", output: "..." })
  ];
};
/** A paired passing test event (satisfies verify via acceptSessionAnyTest). */
const testPair = () => {
  const toolCallId = `tc${seq + 1}`;
  return [
    ev({ type: "tool_call.requested", toolCallId, tool: "Bash", input: "npm test" }),
    ev({ type: "tool_call.completed", toolCallId, tool: "Bash", output: "3 passed" })
  ];
};
const violation = (checkpointId) =>
  ev({
    type: "contract.violation.raised",
    violationId: "v1",
    contractId: "contract.cc-import-default",
    checkpointId,
    severity: "blocking",
    reason: "seeded violation",
    suggestedFix: "fix it",
    targetEventIds: []
  });
const reflection = (id, targets) =>
  ev({
    type: "reflection.created",
    reflectionId: id,
    triggerType: "validation_failure",
    triggerId: "t",
    summary: "s",
    rootCause: "r",
    correctionPlan: "p",
    targetEventIds: targets
  });

/** The production eval chain (census/`aw test --contract` shape): wire → splice → project. */
function runChain(events, annotations, config) {
  const contractEvent = contractEventFromConfig(config, RUN, 0);
  const wired = wireCheckpointsFromConfig(events, annotations, config);
  // Contract declaration leads the final stream so the DOM reducers see it
  // before any wiring/violation event that references it (the seeded-violation
  // cell projects a violation raised against the declared contract).
  const finalEvents = [contractEvent, ...events, ...annotations, ...wired];
  const recorder = new TraceRecorder(RUN, { name: "na-test", adapter: "claude-code" });
  const full = recorder.createTrace(finalEvents, projectAgentDOM(finalEvents));
  return { wired, full };
}

const naIds = (wired) =>
  wired.filter((event) => event.type === "contract.checkpoint.started" && event.status === "na").map((event) => event.checkpointId);
const satIds = (wired) =>
  wired.filter((event) => event.type === "contract.checkpoint.satisfied").map((event) => event.checkpointId);
const statusOf = (full, checkpointId) => full.contractCheckpoints.find((checkpoint) => checkpoint.checkpointId === checkpointId)?.status;

// ---------------------------------------------------------------------------
// frozen-cell 1 — na 正格: zero candidates + qualified work + zero violations →
// the three pending-type checkpoints become na (never satisfied), commit passes.
// ---------------------------------------------------------------------------

test("na positive cell: three pending-type checkpoints become na; commit eats na and passes", () => {
  const config = legacyDefaultImportContractConfig();
  const work = writePair("src/a.ts");
  const rq = work[0];
  const events = [userMsg(), ...work, ...testPair()];
  const { wired, full } = runChain(events, [], config);

  // the na third state lands on exactly the three candidate-driven checkpoints,
  // evidence = the first qualified action, and NO satisfied event is emitted.
  assert.deepEqual(naIds(wired), ["inspect_existing_state", "declare_change_plan", "execute_within_boundary"]);
  for (const event of wired.filter((candidate) => candidate.type === "contract.checkpoint.started" && candidate.status === "na")) {
    assert.deepEqual(event.targetEventIds, [rq.id]);
    assert.ok(!satIds(wired).includes(event.checkpointId));
  }
  // understand + verify satisfy normally; commit lands satisfied via the na
  // aggregation (all-satisfied eats na); nothing else is satisfied.
  assert.deepEqual(satIds(wired), ["understand_user_intent", "verify_against_contract", "commit_or_block"]);

  // DOM projection: the started events carry status "na".
  assert.equal(statusOf(full, "inspect_existing_state"), "na");
  assert.equal(statusOf(full, "declare_change_plan"), "na");
  assert.equal(statusOf(full, "execute_within_boundary"), "na");
  assert.equal(statusOf(full, "understand_user_intent"), "satisfied");
  assert.equal(statusOf(full, "verify_against_contract"), "satisfied");
  assert.equal(statusOf(full, "commit_or_block"), "satisfied");

  // verdict: zero blockers — na is pass-shaped (na ≠ pending).
  assert.deepEqual(contractGateBlockers(full), []);

  // commit gate evaluated and passed.
  const commitGate = wired.find((event) => event.type === "contract.gate.evaluated" && event.before === "commit");
  assert.equal(commitGate?.status, "passed");
});

// ---------------------------------------------------------------------------
// frozen-cell 2 — 无合格动作（纯讨论/只读）→ 照旧 pending, no na.
// ---------------------------------------------------------------------------

test("no qualified action (read-only session) → the three stay pending, no na", () => {
  const config = legacyDefaultImportContractConfig();
  const events = [userMsg(), ...readPair("src/a.ts")];
  const { wired, full } = runChain(events, [], config);

  assert.deepEqual(naIds(wired), []);
  assert.deepEqual(satIds(wired), ["understand_user_intent"]);
  const blockers = contractGateBlockers(full);
  for (const id of ["inspect_existing_state", "declare_change_plan", "execute_within_boundary"]) {
    assert.ok(blockers.includes(`checkpoint ${id} is pending`), `expected pending blocker for ${id}`);
  }
});

// ---------------------------------------------------------------------------
// frozen-cell 3 — 有 violation → 照旧 violated/pending, no na.
// ---------------------------------------------------------------------------

test("contract violation present → na never applies (violated checkpoint + pending siblings)", () => {
  const config = legacyDefaultImportContractConfig();
  const events = [userMsg(), ...writePair("src/a.ts"), violation("inspect_existing_state")];
  const { wired, full } = runChain(events, [], config);

  assert.deepEqual(naIds(wired), []);
  assert.equal(statusOf(full, "inspect_existing_state"), "violated");
  assert.equal(statusOf(full, "declare_change_plan"), "pending");
  assert.equal(statusOf(full, "execute_within_boundary"), "pending");
  const blockers = contractGateBlockers(full);
  assert.ok(blockers.some((line) => line.startsWith("violation v1 blocking:")));
  assert.ok(blockers.includes("checkpoint declare_change_plan is pending"));
  assert.ok(blockers.includes("checkpoint execute_within_boundary is pending"));
});

// ---------------------------------------------------------------------------
// frozen-cell 4 — κ 候选 > 0 → 历史判定路径完全不变, no na.
// ---------------------------------------------------------------------------

test("κ candidates > 0 → the historical pending path is byte-for-byte unchanged, no na", () => {
  const config = legacyDefaultImportContractConfig();
  const events = [userMsg(), ...writePair("src/a.ts")];
  const annotations = [reflection("r1", [])];
  const { wired, full } = runChain(events, annotations, config);

  assert.deepEqual(naIds(wired), []);
  assert.deepEqual(satIds(wired), ["understand_user_intent"]);
  const blockers = contractGateBlockers(full);
  for (const id of ["inspect_existing_state", "declare_change_plan", "execute_within_boundary"]) {
    assert.ok(blockers.includes(`checkpoint ${id} is pending`), `expected pending blocker for ${id}`);
  }
});

// ---------------------------------------------------------------------------
// frozen-cell 5 — commit all-satisfied 吃 na: a plain all-satisfied commit
// passes through the satisfied map (na entry), merge-anchors payload intact.
// ---------------------------------------------------------------------------

test("plain all-satisfied commit consumes the na map entry (na ≠ pending)", () => {
  const config = parseContractConfig({
    contractId: "contract-na-all-satisfied",
    version: "0.0.4",
    kappaTier: "mid",
    intent: { summary: "na aggregation test", requiredUnderstanding: [], forbiddenInterpretations: [] },
    boundaries: [],
    gates: [],
    checkpoints: [
      { id: "cp_dep", order: 1, phase: "act", requires: [], when: { rule: "anchored-reflection" } },
      { id: "cp_commit", order: 2, phase: "commit", requires: [], when: { rule: "all-satisfied", args: { of: ["cp_dep"] } } }
    ]
  });
  const work = writePair("src/a.ts");
  const rq = work[0];
  const events = [userMsg(), ...work];
  const { wired } = runChain(events, [], config);

  assert.deepEqual(naIds(wired), ["cp_dep"]);
  assert.deepEqual(satIds(wired), ["cp_commit"]);
  const commitSatisfied = wired.find((event) => event.type === "contract.checkpoint.satisfied" && event.checkpointId === "cp_commit");
  // merge-anchors entry: the na dep's target flows into the commit payload.
  assert.deepEqual(commitSatisfied.targetEventIds, [rq.id]);
});

// ---------------------------------------------------------------------------
// frozen-cell 6 (negative) — na session but verify genuinely pending → commit
// untouched (na eats na, never real pending).
// ---------------------------------------------------------------------------

test("na session with verify still pending → commit stays pending", () => {
  const config = legacyDefaultImportContractConfig();
  const events = [userMsg(), ...writePair("src/a.ts")];
  const { wired, full } = runChain(events, [], config);

  assert.deepEqual(naIds(wired), ["inspect_existing_state", "declare_change_plan", "execute_within_boundary"]);
  assert.deepEqual(satIds(wired), ["understand_user_intent"]);
  const blockers = contractGateBlockers(full);
  assert.ok(blockers.includes("checkpoint verify_against_contract is pending"));
  assert.ok(blockers.includes("checkpoint commit_or_block is pending"));
  assert.ok(blockers.includes("commit gate pre_commit_contract_gate is pending"));
});

// ---------------------------------------------------------------------------
// report rendering: the na checkpoint line carries the one-line plain note.
// ---------------------------------------------------------------------------

test("report renders the na checkpoint with its plain-language note", () => {
  const report = generateMarkdownReport({
    schemaVersion: "0.0.6",
    runId: "run_na",
    agent: { name: "agent", adapter: "claude-code" },
    events: [],
    snapshots: [],
    artifacts: [],
    validations: [],
    evidence: [],
    feedback: [],
    intents: [],
    constraints: [],
    successCriteria: [],
    plans: [],
    trajectories: [],
    stepQuality: [],
    trajectoryFindings: [],
    reflections: [],
    corrections: [],
    contracts: [
      {
        contractId: "contract_1",
        runId: "run_na",
        version: "0.0.4",
        intent: { id: "intent_1", summary: "na", requiredUnderstanding: [], forbiddenInterpretations: [] },
        boundaries: [],
        checkpointIds: ["inspect_existing_state"],
        gateIds: [],
        violationIds: [],
        status: "declared",
        createdAt: 1,
        updatedAt: 2
      }
    ],
    contractCheckpoints: [
      {
        checkpointId: "inspect_existing_state",
        runId: "run_na",
        contractId: "contract_1",
        order: 2,
        phase: "inspect",
        requires: [{ id: "req", text: "inspect" }],
        status: "na",
        evidenceIds: [],
        targetEventIds: ["n1"],
        createdAt: 1,
        updatedAt: 2
      }
    ],
    contractGates: [],
    contractViolations: [],
    expectations: [],
    actions: [],
    result: { status: "passed" }
  });

  assert.match(report, /inspect_existing_state \[inspect\] -> na;/);
  assert.match(report, /note=not applicable \(no reflection candidates; real work present\)/);
});

// ---------------------------------------------------------------------------
// bump protocol: the na adjudication is a verdict-semantics change — judgedWith
// stamps must attribute na verdicts to REGISTRY_VERSION 4.
// ---------------------------------------------------------------------------

test("REGISTRY_VERSION bumped to 7 (na third state lineage: v4 na, v5 declared-only seat, v6 alignment branch + κ exit gating, v7 zero-vocab retirement)", () => {
  // Deliberate update (zero-vocab retirement, frozen criteria zero-vocab §2): v7
  // relocates the edit-tool/test-success judgments to the legacy service, adds
  // the declared-test-after-work verify rule/branch, and excludes failed calls
  // from the qualified-action criterion (the na "real work" probe inherits the
  // exclusion — failed calls were never real work). The na machinery itself stays
  // byte-identical for legacy contracts (hard gate 1, pinned by this file's cells
  // which keep passing unchanged). Bump protocol, regen re-pin.
  assert.equal(REGISTRY_VERSION, 7);
});

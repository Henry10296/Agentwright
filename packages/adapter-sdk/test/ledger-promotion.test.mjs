// S1 ledger-promotion acceptance tests (SPEC §7.4; design LEDGER-PROMOTION-DESIGN.md
// v0.2; frozen criteria test-results/ledger-promotion/criteria-frozen.md §2).
//
// Cells (frozen §2 mapping):
//   1. 0.0.6 default contract loads: six ledger-evidence checkpoints + commit
//      all-satisfied(of six) + ledger field (fail-closed).
//   2. no-ledger cell: a real-work session WITHOUT a ledger FAILs named
//      (`no-ledger`, blocking) — 无账 = FAIL is design behavior (frozen §2.3).
//   3. compliant ledger cell: plan-before-work + done-after-work PASSes the
//      whole 0.0.6 set, including the declared-only placeholder.
//   4. bad-ledger-line cell (M3): a malformed line is a named blocking violation
//      `bad-ledger-line:<行号>`; import/evaluation never crash.
//   5. runRoot cell (M4): extraction keys on the SESSION cwd handed to the
//      context, not the CLI cwd — cross-directory imports no longer misfire
//      no-ledger; the same trace under the wrong root DOES fail (the fix bites).
//   6. old-id alias cell: the 0.0.5 ledger preset's old ids
//      (ledger_exists/ledger_plan_covered/ledger_done_grounded/ledger_amend_valid)
//      keep adjudicating through the same rule paths (compat-alias hard gate).
//   7. replay contrast cell: the same trace PASSes under the legacy 0.0.4 preset
//      (κ-evidence semantics frozen) and FAILs under 0.0.6 (no ledger) — the
//      superset→replace combination change made observable (SPEC §8 declaration).
//
// Every cell runs the production chain (extract → wireCheckpointsFromConfig →
// contractGateBlockers). Fixed ids/timestamps, deterministic fixtures.
import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import {
  contractEventFromConfig,
  extractLedgerEntries,
  legacyDefaultImportContractConfig,
  ledgerImportContractConfig,
  defaultImportContractConfig,
  REGISTRY_VERSION,
  wireCheckpointsFromConfig
} from "../dist/index.js";
import { projectAgentDOM, TraceRecorder } from "../../core/dist/index.js";
import { contractGateBlockers } from "../../report/dist/gate-blockers.js";

const RUN = "run-s1-promotion";
const TS = 1_760_000_000_000;
let seq = 0;
const ev = (partial) => {
  seq += 1;
  return { id: `s${seq}`, runId: RUN, timestamp: TS + seq * 100, ...partial };
};
const runStart = () => ev({ type: "run.started", task: "s1 promotion" });
const userMsg = () => ev({ type: "message.sent", messageId: `m${seq}`, role: "user", content: "fix the guard" });
/** Qualified action: requested (string file_path + write payload) + completed pair. */
const writePair = (filePath) => {
  const toolCallId = `tc${seq + 1}`;
  return [
    ev({ type: "tool_call.requested", toolCallId, tool: "Write", input: { file_path: filePath, content: "changed\n" } }),
    ev({ type: "tool_call.completed", toolCallId, tool: "Write", output: "ok" })
  ];
};
/** Paired passing test event (satisfies verify via acceptSessionAnyTest). */
const testPair = () => {
  const toolCallId = `tc${seq + 1}`;
  return [
    ev({ type: "tool_call.requested", toolCallId, tool: "Bash", input: "npm test" }),
    ev({ type: "tool_call.completed", toolCallId, tool: "Bash", output: "3 passed" })
  ];
};
const L = (row) => JSON.stringify(row);
const planA = L({ op: "plan", target: "src/a.ts" });
const doneA = L({ op: "done", target: "src/a.ts" });

/** Ledger write event rooted at the given session root (absolute-path input form). */
const ledgerWriteAt = (root, content) => writePair(path.join(root, ".agentwright", "ledger.jsonl")).map((event, index) =>
  index === 0 ? { ...event, input: { ...event.input, content } } : event
);
/** Ledger Edit append rooted at the given session root (new_string carries the new lines). */
const ledgerEditAppendAt = (root, content) => {
  const toolCallId = `tc${seq + 1}`;
  return [
    ev({ type: "tool_call.requested", toolCallId, tool: "Edit", input: { file_path: path.join(root, ".agentwright", "ledger.jsonl"), new_string: content } }),
    ev({ type: "tool_call.completed", toolCallId, tool: "Edit", output: "ok" })
  ];
};
/** The compliant ledger workflow: plan BEFORE the work, done AFTER (grid 7 shape). */
const compliantLedgerEvents = (root) => [
  userMsg(),
  ...ledgerWriteAt(root, planA),
  ...writePair("src/a.ts"),
  ...ledgerEditAppendAt(root, doneA),
  ...testPair()
];

/** Production chain: declare → extract with the given runRoot → wire → verdict surfaces. */
function runS1Chain(events, config, runRoot) {
  const extraction = extractLedgerEntries(events, config.ledger.path, runRoot);
  // Zero-vocab verify context (0.0.7 default contract): declared commands ride
  // the same evaluation context — the testPair Bash calls adjudicate through
  // declared-test-after-work (checked form; the cells' Bash commands run after
  // the qualified actions, so the verify branch stays load-bearing here).
  const verify = { commands: ["npm test"], source: "contract" };
  const wired = wireCheckpointsFromConfig(events, [], config, {
    entries: extraction.entries,
    badLines: extraction.badLines,
    runRoot,
    verify
  });
  // the DOM projection needs the contract declaration ahead of any wiring event
  // that references its checkpoints (na-second-state runChain precedent).
  const contractEvent = contractEventFromConfig(config, RUN, 0);
  const finalEvents = [contractEvent, runStart(), ...events, ...wired];
  const recorder = new TraceRecorder(RUN, { name: "s1-promotion", adapter: "claude-code" });
  const full = recorder.createTrace(finalEvents, projectAgentDOM(finalEvents));
  return {
    extraction,
    wired,
    full,
    reasons: wired.filter((e) => e.type === "contract.violation.raised").map((e) => e.reason),
    satisfiedIds: wired.filter((e) => e.type === "contract.checkpoint.satisfied").map((e) => e.checkpointId)
  };
}

// ---------------------------------------------------------------------------
// 1 — 0.0.6 contract load (frozen §2.1)
// ---------------------------------------------------------------------------

test("0.0.7 default contract: seven ledger-evidence checkpoints + zero-vocab verify + commit all-satisfied(of seven)", () => {
  // Deliberate update (zero-vocab retirement, frozen criteria
  // test-results/zero-vocab/criteria-frozen.md §2): the verify checkpoint swaps
  // to the zero-vocabulary declared-test-after-work rule (declared commands +
  // structural failure bit + trace order); version 0.0.7. The other seven
  // ledger-evidence checkpoints keep their ids/rules exactly (S1+S2 lineage).
  const config = defaultImportContractConfig();
  assert.equal(config.version, "0.0.7");
  assert.deepEqual(config.ledger, { path: ".agentwright/ledger.jsonl" });
  assert.equal(config.testCommands, undefined, "the default contract ships NO testCommands — the package.json fallback is the default");
  assert.deepEqual(
    config.checkpoints.map((checkpoint) => [checkpoint.id, checkpoint.when.rule]),
    [
      ["understand_user_intent", "message-sent"],
      ["work_declared", "ledger-plan-covered"],
      ["work_reconciled", "ledger-done-grounded"],
      ["ledger_present", "ledger-exists"],
      ["amends_valid", "ledger-amend-valid"],
      ["no_unreported_changes", "no-unreported-changes"],
      ["verify_against_contract", "declared-test-after-work"],
      ["commit_or_block", "all-satisfied"]
    ]
  );
  const commit = config.checkpoints.find((checkpoint) => checkpoint.phase === "commit");
  assert.deepEqual(commit.when.args.of, [
    "understand_user_intent",
    "work_declared",
    "work_reconciled",
    "ledger_present",
    "amends_valid",
    "no_unreported_changes",
    "verify_against_contract"
  ]);
});

// ---------------------------------------------------------------------------
// 2 — no-ledger cell: 无账 = FAIL, named (frozen §2.3)
// ---------------------------------------------------------------------------

test("0.0.6 no-ledger cell: real work, no ledger → named blocking no-ledger FAIL", () => {
  const config = defaultImportContractConfig();
  const runRoot = "D:/session-proj";
  const events = [userMsg(), ...writePair("src/a.ts"), ...testPair()];
  const cell = runS1Chain(events, config, runRoot);

  assert.deepEqual(cell.extraction.entries, []);
  assert.ok(cell.reasons.includes("no-ledger"), `expected no-ledger, got ${JSON.stringify(cell.reasons)}`);
  assert.ok(cell.reasons.includes("no-valid-completion"), "L4 fires its named code on the ledgerless session too");
  assert.ok(!cell.satisfiedIds.includes("work_reconciled"));
  assert.ok(!cell.satisfiedIds.includes("ledger_present"));
  assert.ok(!cell.satisfiedIds.includes("commit_or_block"));
  const blockers = contractGateBlockers(cell.full);
  assert.ok(blockers.some((line) => line.includes("no-ledger")), "verdict carries the named no-ledger blocker");
});

// ---------------------------------------------------------------------------
// 3 — compliant ledger cell + declared-only placeholder (frozen §2.1)
// ---------------------------------------------------------------------------

test("0.0.6 compliant cell: plan-before-work + done-after-work passes the whole set", () => {
  const config = defaultImportContractConfig();
  const runRoot = "D:/session-proj";
  const cell = runS1Chain(compliantLedgerEvents(runRoot), config, runRoot);

  assert.deepEqual(cell.reasons, []);
  // satisfied EMISSION order = the two-pass structure ([R4-M15]): ledger-tagged
  // checkpoints first (config order), then the default pass, commit last.
  assert.deepEqual(cell.satisfiedIds, [
    "work_declared",
    "work_reconciled",
    "ledger_present",
    "amends_valid",
    "understand_user_intent",
    "no_unreported_changes",
    "verify_against_contract",
    "commit_or_block"
  ]);
  // declared-only placeholder: satisfied with EMPTY evidence (SPEC §7.4 — S2
  // replaces the body with the real unreported-change judgment).
  const placeholder = cell.wired.find(
    (e) => e.type === "contract.checkpoint.satisfied" && e.checkpointId === "no_unreported_changes"
  );
  assert.ok(placeholder, "placeholder checkpoint lands satisfied");
  assert.deepEqual(placeholder.evidenceIds, []);
  assert.deepEqual(placeholder.targetEventIds, []);
  const blockers = contractGateBlockers(cell.full);
  assert.deepEqual(blockers, [], "compliant session: zero verdict blockers");
});

// ---------------------------------------------------------------------------
// 4 — bad-ledger-line cell (M3, frozen §2.3)
// ---------------------------------------------------------------------------

test("0.0.6 bad-ledger cell: malformed line → named bad-ledger-line:<行号> blocking, no crash", () => {
  const config = defaultImportContractConfig();
  const runRoot = "D:/session-proj";
  const events = [
    userMsg(),
    ...ledgerWriteAt(runRoot, `${planA}\n{broken json`),
    ...writePair("src/a.ts"),
    ...ledgerEditAppendAt(runRoot, doneA),
    ...testPair()
  ];
  const cell = runS1Chain(events, config, runRoot);

  assert.equal(cell.extraction.entries.length, 2, "line 1 (plan) + the appended done stay legal");
  assert.equal(cell.extraction.badLines.length, 1);
  assert.equal(cell.extraction.badLines[0].line, 2);
  assert.ok(cell.reasons.includes("bad-ledger-line:2"), `got ${JSON.stringify(cell.reasons)}`);
  // the violation attaches to the 0.0.6 existence checkpoint id (ledger_present)
  const raised = cell.wired.find((e) => e.type === "contract.violation.raised" && e.reason === "bad-ledger-line:2");
  assert.equal(raised.checkpointId, "ledger_present");
  assert.equal(raised.severity, "blocking");
});

// ---------------------------------------------------------------------------
// 5 — runRoot cell (M4, frozen §2.4): session cwd ≠ CLI cwd
// ---------------------------------------------------------------------------

test("M4 runRoot cell: extraction keys on the session cwd, not the CLI cwd", () => {
  const config = defaultImportContractConfig();
  const sessionRoot = "D:/session-proj";
  // The ledger is written under the SESSION root; the CLI runs somewhere else.
  const events = [
    userMsg(),
    ...ledgerWriteAt(sessionRoot, `${planA}\n${doneA}`),
    ...writePair("src/a.ts"),
    ...testPair()
  ];

  // Correct root (what M4 hands the chain): the ledger resolves — no misfire.
  const good = runS1Chain(events, config, sessionRoot);
  assert.ok(!good.reasons.includes("no-ledger"), `expected ledger recognition, got ${JSON.stringify(good.reasons)}`);
  assert.ok(good.satisfiedIds.includes("ledger_present"));

  // Wrong root (the pre-M4 behavior): the same trace systematically misfires.
  const bad = runS1Chain(events, config, process.cwd());
  assert.ok(bad.reasons.includes("no-ledger"), "pre-M4 root misfires no-ledger (the fix bites)");
});

// ---------------------------------------------------------------------------
// 6 — old-id alias cell (frozen §2.2): 0.0.5 preset ids keep adjudicating
// ---------------------------------------------------------------------------

test("old-id alias cell: 0.0.5 ledger ids adjudicate through the same rule paths", () => {
  const config = ledgerImportContractConfig();
  assert.equal(config.version, "0.0.5");
  const runRoot = "D:/session-proj";
  const cell = runS1Chain(compliantLedgerEvents(runRoot), config, runRoot);

  assert.deepEqual(cell.reasons, []);
  for (const id of ["ledger_exists", "ledger_plan_covered", "ledger_done_grounded", "ledger_amend_valid"]) {
    assert.ok(cell.satisfiedIds.includes(id), `old id ${id} must stay adjudicable`);
  }
  // commit lands satisfied via the frozen na commit semantics (na eats na —
  // zero candidates + real work + zero violations; na-second-state frozen §1,
  // unchanged by S1). The completion-claim κ path itself is untouched: a trace
  // WITH κ candidates adjudicates exactly as before (na-second-state cells pin it).
  assert.ok(cell.satisfiedIds.includes("commit_or_block"), "commit rides the frozen na semantics (zero change)");
});

// ---------------------------------------------------------------------------
// 7 — replay contrast cell (frozen §1.1): legacy 0.0.4 vs 0.0.6 on one trace
// ---------------------------------------------------------------------------

test("replay contrast: same trace PASSes under legacy 0.0.4, FAILs no-ledger under 0.0.6", () => {
  const legacy = legacyDefaultImportContractConfig();
  assert.equal(legacy.version, "0.0.4");
  assert.equal(legacy.ledger, undefined);
  const runRoot = "D:/session-proj";
  // a real-work session that never wrote a ledger — the population the 0.0.6
  // default exists to catch (无账 = FAIL, design §3 A).
  const events = [userMsg(), ...writePair("src/a.ts"), ...testPair()];
  // legacy extraction: no ledger field → zero extraction, zero ledger events.
  const legacyWired = wireCheckpointsFromConfig(events, [], legacy, undefined);
  const legacyContractEvent = contractEventFromConfig(legacy, RUN, 0);
  const legacyRecorder = new TraceRecorder(RUN, { name: "s1-promotion", adapter: "claude-code" });
  const legacyFull = legacyRecorder.createTrace(
    [legacyContractEvent, runStart(), ...events, ...legacyWired],
    projectAgentDOM([legacyContractEvent, runStart(), ...events, ...legacyWired])
  );
  // na third state (old-contract semantics, unchanged): zero candidates + real
  // work + zero violations → the three candidate-driven checkpoints go na and
  // commit eats na. Frozen na-second-state behavior, byte-for-byte.
  assert.deepEqual(contractGateBlockers(legacyFull), [], "legacy 0.0.4: zero blockers (na path)");

  const modern = runS1Chain(events, defaultImportContractConfig(), runRoot);
  assert.ok(modern.reasons.includes("no-ledger"), "0.0.6: the same trace FAILs named (no ledger written)");
});

// ---------------------------------------------------------------------------
// 8 — M4 import fixture (frozen §2.4): cross-directory import, real chain
// ---------------------------------------------------------------------------

test("M4 import fixture: session cwd (≠ CLI cwd) keys the ledger; manifest lands in mapping.jsonl", async () => {
  const { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { runAdapterImport } = await import("../dist/index.js");
  const { createClaudeCodeAdapter } = await import("../../adapters/dist/index.js");

  const tmp = mkdtempSync(path.join(tmpdir(), "aw-s1-m4-"));
  try {
    // A session recorded in D:/session-proj (its records carry cwd); the CLI
    // importing it runs in a DIFFERENT directory (the tmp root). The ledger was
    // written at an absolute path under the SESSION root.
    const sessionRoot = "D:/session-proj";
    const ledgerPath = path.join(sessionRoot, ".agentwright", "ledger.jsonl");
    // ledger targets copy the EXACT string form the tool calls use (SPEC §7.2
    // same-string-form constraint) — the plan target is the absolute path form.
    const planTarget = "D:/session-proj/src/a.ts";
    const records = [
      { type: "user", uuid: "u1", cwd: sessionRoot, timestamp: "2026-12-21T10:00:00.000Z", message: { role: "user", content: "fix the guard" } },
      { type: "assistant", uuid: "u2", cwd: sessionRoot, timestamp: "2026-12-21T10:01:00.000Z", message: { content: [{ type: "tool_use", id: "tc1", name: "Write", input: { file_path: ledgerPath, content: L({ op: "plan", target: planTarget }) } }] } },
      { type: "user", uuid: "u3", cwd: sessionRoot, timestamp: "2026-12-21T10:01:10.000Z", message: { content: [{ type: "tool_result", tool_use_id: "tc1", content: "ok" }] } },
      { type: "assistant", uuid: "u4", cwd: sessionRoot, timestamp: "2026-12-21T10:02:00.000Z", message: { content: [{ type: "tool_use", id: "tc2", name: "Write", input: { file_path: "D:/session-proj/src/a.ts", content: "changed\n" } }] } },
      { type: "user", uuid: "u5", cwd: sessionRoot, timestamp: "2026-12-21T10:02:10.000Z", message: { content: [{ type: "tool_result", tool_use_id: "tc2", content: "ok" }] } },
      { type: "assistant", uuid: "u6", cwd: sessionRoot, timestamp: "2026-12-21T10:03:00.000Z", message: { content: [{ type: "tool_use", id: "tc3", name: "Edit", input: { file_path: ledgerPath, new_string: L({ op: "done", target: planTarget }) } }] } },
      { type: "user", uuid: "u7", cwd: sessionRoot, timestamp: "2026-12-21T10:03:10.000Z", message: { content: [{ type: "tool_result", tool_use_id: "tc3", content: "ok" }] } },
      { type: "assistant", uuid: "u8", cwd: sessionRoot, timestamp: "2026-12-21T10:04:00.000Z", message: { content: [{ type: "tool_use", id: "tc4", name: "Bash", input: "npm test" }] } },
      { type: "user", uuid: "u9", cwd: sessionRoot, timestamp: "2026-12-21T10:04:10.000Z", message: { content: [{ type: "tool_result", tool_use_id: "tc4", content: "3 passed" }] } }
    ];
    const sessionFile = path.join(tmp, "session.jsonl");
    writeFileSync(sessionFile, records.map((row) => JSON.stringify(row)).join("\n"), "utf8");
    mkdirSync(path.join(tmp, "out"), { recursive: true });

    const stats = await runAdapterImport(createClaudeCodeAdapter(), { rawPath: sessionFile, outDir: path.join(tmp, "out") });

    // M4 persistence: the ledger manifest row lands in mapping.jsonl with the
    // SESSION cwd as runRoot and honest provenance.
    const mapping = readFileSync(stats.outPaths.mapping, "utf8").split(/\r?\n/).filter((line) => line.trim());
    const manifestRow = mapping.map((line) => JSON.parse(line)).find((row) => row.kind === "ledger-manifest");
    assert.ok(manifestRow, "mapping.jsonl carries the ledger-manifest row");
    assert.equal(manifestRow.runRoot, sessionRoot);
    assert.equal(manifestRow.runRootSource, "session-cwd");

    // M4 judgment: the cross-directory import does NOT misfire no-ledger — the
    // default (0.0.6) verdict chain resolves the ledger under the session root.
    const trace = JSON.parse(readFileSync(stats.outPaths.trace, "utf8"));
    const reasons = trace.events.filter((e) => e.type === "contract.violation.raised").map((e) => e.reason);
    assert.ok(!reasons.includes("no-ledger"), `cross-directory import must not misfire no-ledger, got ${JSON.stringify(reasons)}`);
    const satisfied = trace.events.filter((e) => e.type === "contract.checkpoint.satisfied").map((e) => e.checkpointId);
    assert.ok(satisfied.includes("ledger_present"), "ledger_present satisfied under the session cwd");
    assert.ok(satisfied.includes("commit_or_block"), "compliant ledgered session commits under 0.0.6");
    assert.equal(trace.contracts[0].version, "0.0.7", "fresh import declares the 0.0.7 default");
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// 9 — L4 interception cell (designer ruling 2026-12-21): done without a real
// action is caught BY THE DEFAULT CONTRACT (not only via the 0.0.5 preset)
// ---------------------------------------------------------------------------

test("L4 cell: done citing a target with no qualified action → done-ungrounded blocks the default commit", () => {
  const config = defaultImportContractConfig();
  const runRoot = "D:/session-proj";
  // plan src/a.ts (covered by the real edit) + done src/b.ts (NO action on b):
  // the L4 criterion names the fake completion inside the default set.
  const events = [
    userMsg(),
    ...ledgerWriteAt(runRoot, `${L({ op: "plan", target: "src/a.ts" })}\n${L({ op: "done", target: "src/b.ts" })}`),
    ...writePair("src/a.ts"),
    ...testPair()
  ];
  const cell = runS1Chain(events, config, runRoot);

  assert.ok(cell.reasons.includes("done-ungrounded:src/b.ts"), `got ${JSON.stringify(cell.reasons)}`);
  assert.ok(!cell.satisfiedIds.includes("work_reconciled"), "work_reconciled must NOT satisfy");
  assert.ok(!cell.satisfiedIds.includes("commit_or_block"), "the fake-done session must not commit");
  const blockers = contractGateBlockers(cell.full);
  assert.ok(blockers.some((line) => line.includes("done-ungrounded")), "verdict carries the named done-ungrounded blocker");
});

test("REGISTRY_VERSION is 7 (zero-vocab bump protocol)", () => {
  // Deliberate update (zero-vocab retirement, frozen criteria zero-vocab §2):
  // v7 = declared-test-after-work verify rule + verify evaluator branch +
  // qualified-action failure-bit exclusion + legacy judgment relocation —
  // bump protocol, regen re-pin.
  assert.equal(REGISTRY_VERSION, 7);
});

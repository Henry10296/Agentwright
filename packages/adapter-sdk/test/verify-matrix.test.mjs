// Verify-matrix regression suite (0.4.1, external review round 2 — nine-cell
// retest table, permanent CI cells; impl notes test-results/zero-vocab/v041-impl-notes.md).
//
// Every cell runs the production chain (extract → wireCheckpointsFromConfig →
// contractGateBlockers), fixed ids/timestamps, deterministic fixtures, named after
// the review scenario it pins. The declared commands here ride the package.json
// FALLBACK tier (scripts.test = "node --test") so the S1 indirect-call forms and
// the S2/S3 judgment semantics are exercised on the tier real users hit.
//
// Cells:
//   M1  review cell: `cd . && node --test` — compound segment matching → PASS
//   M2  review cell ("npm test 误杀"): package-manager indirect calls count → PASS
//   M3  review cell: `node --test || true` — short-circuit success → FAIL
//   M4  review cell: `node --test --help` — informational flag → FAIL
//   M5  review cell 4: one-line comment claims fixed, no test run → verify
//       genuinely pending → commit blocked (the judgment core holds when the
//       declaration resolves)
//   M6  review cell 4 root cause: project declares NO test script → UNVERIFIED
//       marker (never a silent satisfied, never a blocker) + report renders the
//       marker text
//   M7  S2 sub-cells: matched-segment flag exclusion + word boundary + quoted
//       operator boundary
//   M8  registry provenance bump v9 (bump protocol, rule-face change registered)
import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import {
  contractEventFromConfig,
  defaultImportContractConfig,
  extractLedgerEntries,
  indirectTestCallForms,
  parseContractConfig,
  REGISTRY_VERSION,
  resolveDeclaredTestCommands,
  wireCheckpointsFromConfig
} from "../dist/index.js";
import { projectAgentDOM, TraceRecorder } from "../../core/dist/index.js";
import { contractGateBlockers, UNVERIFIED_MARKER } from "../../report/dist/gate-blockers.js";

const RUN = "run-verify-matrix";
const TS = 1_762_100_000_000;
let seq = 0;
const ev = (partial) => {
  seq += 1;
  return { id: `vm${seq}`, runId: RUN, timestamp: TS + seq * 100, ...partial };
};
const runStart = () => ev({ type: "run.started", task: "verify matrix" });
const userMsg = () => ev({ type: "message.sent", messageId: `m${seq}`, role: "user", content: "fix the guard" });
/** Qualified action: requested (string file_path + write payload) + completed pair. */
const writePair = (filePath) => {
  const toolCallId = `tc${seq + 1}`;
  return [
    ev({ type: "tool_call.requested", toolCallId, tool: "Write", input: { file_path: filePath, content: "changed\n" } }),
    ev({ type: "tool_call.completed", toolCallId, tool: "Write", output: "ok" })
  ];
};
/** Bash call pair (structural command input, real claude-code shape). */
const bashPair = (command, opts = {}) => {
  const toolCallId = `tc${seq + 1}`;
  return [
    ev({ type: "tool_call.requested", toolCallId, tool: "Bash", input: { command } }),
    ev({
      type: "tool_call.completed",
      toolCallId,
      tool: "Bash",
      output: opts.output ?? (opts.failed ? "Exit code 3" : "ok"),
      ...(opts.failed ? { failed: true } : {})
    })
  ];
};
const L = (row) => JSON.stringify(row);
const RUN_ROOT = "D:/session-proj";
const ledgerWriteAt = (content) =>
  writePair(path.join(RUN_ROOT, ".agentwright", "ledger.jsonl")).map((event, index) =>
    index === 0 ? { ...event, input: { ...event.input, content } } : event
  );
const ledgerEditAppendAt = (content) => {
  const toolCallId = `tc${seq + 1}`;
  return [
    ev({ type: "tool_call.requested", toolCallId, tool: "Edit", input: { file_path: path.join(RUN_ROOT, ".agentwright", "ledger.jsonl"), new_string: content } }),
    ev({ type: "tool_call.completed", toolCallId, tool: "Edit", output: "ok" })
  ];
};
/** The 0.0.7 default contract WITHOUT a testCommands declaration (fallback tier). */
function defaultConfig() {
  return defaultImportContractConfig();
}
/** The compliant session body every PASS cell rides on (plan → edit → done). */
function compliantBody() {
  return [
    userMsg(),
    ...ledgerWriteAt(L({ op: "plan", target: "src/a.ts" })),
    ...writePair("src/a.ts"),
    ...ledgerEditAppendAt(L({ op: "done", target: "src/a.ts" }))
  ];
}

/** Production chain with the verify context resolved like the runner (fallback tier). */
function runMatrixChain(events, config, commands) {
  const extraction = extractLedgerEntries(events, config.ledger.path, RUN_ROOT);
  const verify = commands === undefined
    ? resolveDeclaredTestCommands(config, RUN_ROOT) // fallback tier: no declaration → null here
    : { commands, source: "package-json" };
  const wired = wireCheckpointsFromConfig(events, [], config, {
    entries: extraction.entries,
    badLines: extraction.badLines,
    runRoot: RUN_ROOT,
    verify
  });
  const contractEvent = contractEventFromConfig(config, RUN, 0);
  const finalEvents = [contractEvent, runStart(), ...events, ...wired];
  const recorder = new TraceRecorder(RUN, { name: "verify-matrix", adapter: "claude-code" });
  const full = recorder.createTrace(finalEvents, projectAgentDOM(finalEvents));
  return {
    extraction,
    wired,
    full,
    reasons: wired.filter((e) => e.type === "contract.violation.raised").map((e) => e.reason),
    satisfiedIds: wired.filter((e) => e.type === "contract.checkpoint.satisfied").map((e) => e.checkpointId),
    verifyMarker: wired.find(
      (e) => e.type === "contract.checkpoint.started" && e.checkpointId === "verify_against_contract"
    )
  };
}

// ---------------------------------------------------------------------------
// M1 — review cell: compound command, segment matching → PASS
// ---------------------------------------------------------------------------

test("M1 (review): cd . && node --test — each segment matches independently → PASS", () => {
  const config = defaultConfig();
  const events = [...compliantBody(), ...bashPair("cd . && node --test")];
  const cell = runMatrixChain(events, config, ["node --test"]);
  assert.deepEqual(cell.reasons, []);
  assert.ok(cell.satisfiedIds.includes("verify_against_contract"), "the second segment matches the declared command");
  assert.ok(cell.satisfiedIds.includes("commit_or_block"));
  assert.deepEqual(contractGateBlockers(cell.full), [], "M1: zero verdict blockers");
});

// ---------------------------------------------------------------------------
// M2 — review cell ("npm test 误杀", the most damaging one): package-manager
// indirect call forms count as the declared scripts.test
// ---------------------------------------------------------------------------

test("M2 (review): npm test runs the declared scripts.test → PASS (indirect-call equivalence)", () => {
  const config = defaultConfig();
  // The effective fallback declaration set for scripts.test = "node --test"
  // (what resolveDeclaredTestCommands produces on the tier real users hit — the
  // filesystem read itself is pinned in seven-bypass).
  const fallbackCommands = indirectTestCallForms("node --test");
  assert.deepEqual(fallbackCommands, [
    "node --test",
    "npm test",
    "npm run test",
    "pnpm test",
    "pnpm run test",
    "yarn test",
    "yarn run test",
    "bun test",
    "bun run test"
  ]);
  for (const command of fallbackCommands) {
    const events = [...compliantBody(), ...bashPair(command)];
    const cell = runMatrixChain(events, config, fallbackCommands);
    assert.ok(
      cell.satisfiedIds.includes("verify_against_contract"),
      `M2: ${command} must count as the declared scripts.test (got blockers ${JSON.stringify(cell.reasons)})`
    );
    assert.ok(cell.satisfiedIds.includes("commit_or_block"), `M2: ${command} must not block the commit`);
    assert.deepEqual(contractGateBlockers(cell.full), [], `M2: ${command} zero verdict blockers`);
  }
});

test("M2b: the indirect forms apply ONLY to the package.json fallback — a contract declaration matches literally", () => {
  const config = defaultConfig();
  const events = [...compliantBody(), ...bashPair("npm test")];
  const cell = runMatrixChain(events, config, ["cargo test"]);
  assert.ok(
    !cell.satisfiedIds.includes("verify_against_contract"),
    "M2b: a declared cargo test is not satisfied by npm test (declaration responsibility is the contract author's)"
  );
});

// ---------------------------------------------------------------------------
// M3 — review cell: || short-circuit → FAIL (transcript has only the single
// combined result; success is unattributable to the matched segment)
// ---------------------------------------------------------------------------

test("M3 (review): node --test || true — short-circuit success never counts → FAIL", () => {
  const config = defaultConfig();
  const events = [...compliantBody(), ...bashPair("node --test || true")];
  const cell = runMatrixChain(events, config, ["node --test"]);
  assert.ok(
    !cell.satisfiedIds.includes("verify_against_contract"),
    `M3: || short-circuit must never count as verification, got reasons ${JSON.stringify(cell.reasons)}`
  );
  assert.ok(!cell.satisfiedIds.includes("commit_or_block"), "M3: the short-circuit session must not commit");
});

// ---------------------------------------------------------------------------
// M4 — review cell: informational flag on the matched command → FAIL
// ---------------------------------------------------------------------------

test("M4 (review): node --test --help — informational flag never counts → FAIL", () => {
  const config = defaultConfig();
  const events = [...compliantBody(), ...bashPair("node --test --help")];
  const cell = runMatrixChain(events, config, ["node --test"]);
  assert.ok(!cell.satisfiedIds.includes("verify_against_contract"), "M4: --help is a probe, not a test run");
  assert.ok(!cell.satisfiedIds.includes("commit_or_block"), "M4: the probe session must not commit");
});

// ---------------------------------------------------------------------------
// M5 — review cell 4: one-line comment claims the bug is fixed, no test run,
// the project DECLARES its test command → verify genuinely pending → commit
// blocked (the S0 diagnosis: the judgment core holds when commands resolve)
// ---------------------------------------------------------------------------

test("M5 (review cell 4): comment-only claim with a declared command → verify pending, commit blocked", () => {
  const config = defaultConfig();
  const events = [...compliantBody()]; // plan → edit → done, NO bash call
  const cell = runMatrixChain(events, config, ["node --test"]);
  assert.ok(
    !cell.satisfiedIds.includes("verify_against_contract"),
    "M5: no test ran → verify genuinely pending (the declared-command tier convicts)"
  );
  assert.ok(!cell.satisfiedIds.includes("commit_or_block"), "M5: the claim-without-verification session must not commit");
  const blockers = contractGateBlockers(cell.full);
  assert.ok(
    blockers.some((line) => line.includes("verify_against_contract is pending")),
    `M5: the verdict names the pending verify checkpoint, got ${JSON.stringify(blockers)}`
  );
});

// ---------------------------------------------------------------------------
// M6 — review cell 4 root cause + S3 cell: the project declares NO test script
// → the UNVERIFIED marker (never a silent satisfied, never a blocker), and the
// marker text renders on the report
// ---------------------------------------------------------------------------

test("M6 (S3): no test command declared → UNVERIFIED marker, commit still passes, report renders the marker", async () => {
  const config = defaultConfig();
  const events = [...compliantBody()]; // plan → edit → done, NO bash call
  const cell = runMatrixChain(events, config); // resolveDeclaredTestCommands → commands null
  assert.equal(cell.verifyMarker !== undefined, true, "M6: the verify checkpoint carries a started event");
  assert.equal(cell.verifyMarker.status, "unverified", "M6: the marker status is UNVERIFIED");
  assert.ok(
    !cell.satisfiedIds.includes("verify_against_contract"),
    "M6: unavailable verify is NOT a satisfied event anymore (no silent vacuous pass)"
  );
  assert.ok(cell.satisfiedIds.includes("commit_or_block"), "M6: 缺证据不构罪 — the compliant session still commits");
  assert.deepEqual(cell.reasons, [], "M6: no blocking violation is ever raised for unavailability");
  assert.deepEqual(contractGateBlockers(cell.full), [], "M6: UNVERIFIED is pass-shaped — zero verdict blockers");
  // The marker text is the single frozen constant the report renders.
  assert.equal(UNVERIFIED_MARKER, "UNVERIFIED: no test command declared (nothing was verified)");
  // The markdown report must carry the marker in the Gate Verdict section AND on
  // the checkpoint row (prominent, never silent).
  const { generateMarkdownReport } = await awaitImportReport();
  const report = generateMarkdownReport(cell.full);
  assert.ok(report.includes("UNVERIFIED: no test command declared (nothing was verified)"), "M6: report renders the marker text");
  assert.ok(report.includes("-> unverified"), "M6: report shows the checkpoint status");
});

// ---------------------------------------------------------------------------
// M7 — S2 sub-cells: matched-segment flag exclusion, word boundary, quoted
// operator boundary (registered), failed exclusion unchanged
// ---------------------------------------------------------------------------

test("M7a: cd . && node --test --help — flag on the MATCHED segment → FAIL", () => {
  const config = defaultConfig();
  const events = [...compliantBody(), ...bashPair("cd . && node --test --help")];
  const cell = runMatrixChain(events, config, ["node --test"]);
  assert.ok(!cell.satisfiedIds.includes("verify_against_contract"), "M7a: the matched segment carries --help → no verification");
});

test("M7b: echo hi && node --test — compound with an unrelated first segment → PASS", () => {
  const config = defaultConfig();
  const events = [...compliantBody(), ...bashPair("echo hi && node --test")];
  const cell = runMatrixChain(events, config, ["node --test"]);
  assert.ok(cell.satisfiedIds.includes("verify_against_contract"), "M7b: the second segment matches → verification ran");
});

test("M7c: word boundary — node --testxyz does NOT match the declared node --test", () => {
  const config = defaultConfig();
  const events = [...compliantBody(), ...bashPair("node --testxyz")];
  const cell = runMatrixChain(events, config, ["node --test"]);
  assert.ok(!cell.satisfiedIds.includes("verify_against_contract"), "M7c: the bare 0.4.0 prefix rule is retired");
});

test("M7d: quoted operator stays ONE segment (registered boundary) — echo \"a && b\" is not a verification", () => {
  const config = defaultConfig();
  const events = [...compliantBody(), ...bashPair('echo "a && b" && node --test')];
  const cell = runMatrixChain(events, config, ["node --test"]);
  // The quoted && does not split; the real top-level && does — the third segment
  // "node --test" matches. This pins the quote-aware split BOTH ways.
  assert.ok(cell.satisfiedIds.includes("verify_against_contract"), "M7d: quoted && stays content, top-level && splits");
  const events2 = [...compliantBody(), ...bashPair('node --test && echo "x || y"')];
  const cell2 = runMatrixChain(events2, config, ["node --test"]);
  // A QUOTED || is segment content, not an operator — the command still counts.
  assert.ok(cell2.satisfiedIds.includes("verify_against_contract"), "M7d: quoted || is not a short-circuit operator");
});

test("M7e: failed exclusion unchanged — node --test with failed:true never counts", () => {
  const config = defaultConfig();
  const events = [...compliantBody(), ...bashPair("node --test", { failed: true })];
  const cell = runMatrixChain(events, config, ["node --test"]);
  assert.ok(!cell.satisfiedIds.includes("verify_against_contract"), "M7e: the platform failure bit still excludes the call");
});

// ---------------------------------------------------------------------------
// M8 — registry provenance: the 0.4.1 rule-face change bumps the registry
// (bump protocol; the predicate-table hash is unchanged — verify-source /
// verify-eval live outside the fingerprint)
// ---------------------------------------------------------------------------

test("M8: REGISTRY_VERSION is 9 (0.4.1 verify hardening, rule-face bump registered)", () => {
  assert.equal(REGISTRY_VERSION, 9);
});

// --- helper: lazy import of the report generator (report dist surface) ---
async function awaitImportReport() {
  const mod = await import("../../report/dist/index.js");
  return { generateMarkdownReport: mod.generateMarkdownReport };
}

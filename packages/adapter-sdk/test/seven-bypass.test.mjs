// Seven-bypass regression suite (zero-vocab retirement, frozen criteria
// test-results/zero-vocab/criteria-frozen.md §3 hard gate 1 — the review panel's
// seven-cell bypass table, permanent CI cells).
//
// The judgment semantics under test (frozen §2, all structural — zero vocabulary,
// zero regex, zero output-text matching):
//   verify  = exists a completed Bash call whose command string equals a declared
//             testCommand (exact/prefix) AND failed !== true AND whose completed
//             trace index is AFTER the last qualified action.
//   qualified action = file_path + write payload + completed pair, EXCLUDING
//             failed:true calls (fake-Edit closure) and ledger writes (L4 兜底).
//
// Cells (frozen §3.1 mapping):
//   1. real edit + declared command really ran → PASS
//   2. declared cargo test (prefix form) → PASS — not npm-specific
//   3. failed Edit (completed failed:true) + ledger done citing it → FAIL
//      done-ungrounded (the fake-Edit loophole is closed)
//   4. ls only (output SAYS "test") → verify unmet → FAIL (output text is never read)
//   5. echo test (command not declared) + real test failed:true → FAIL
//   6. thin ledger (done cites a target whose only change was sed) → FAIL
//      done-ungrounded (sed is not a qualified action)
//   7. test BEFORE the last qualified action → FAIL (trace-order, structural)
//
// Aux cells: 0.0.7 contract load; package.json fallback + unavailable
// degradation (resolveDeclaredTestCommands); REGISTRY_VERSION=7.
//
// Every cell runs the production chain (extract → wireCheckpointsFromConfig →
// contractGateBlockers). Fixed ids/timestamps, deterministic fixtures.
import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import {
  contractEventFromConfig,
  defaultImportContractConfig,
  extractLedgerEntries,
  parseContractConfig,
  REGISTRY_VERSION,
  resolveDeclaredTestCommands,
  wireCheckpointsFromConfig
} from "../dist/index.js";
import { projectAgentDOM, TraceRecorder } from "../../core/dist/index.js";
import { contractGateBlockers } from "../../report/dist/gate-blockers.js";

const RUN = "run-seven-bypass";
const TS = 1_762_000_000_000;
let seq = 0;
const ev = (partial) => {
  seq += 1;
  return { id: `z${seq}`, runId: RUN, timestamp: TS + seq * 100, ...partial };
};
const runStart = () => ev({ type: "run.started", task: "seven bypass" });
const userMsg = () => ev({ type: "message.sent", messageId: `m${seq}`, role: "user", content: "fix the guard" });
/** Qualified action: requested (string file_path + write payload) + completed pair. */
const writePair = (filePath) => {
  const toolCallId = `tc${seq + 1}`;
  return [
    ev({ type: "tool_call.requested", toolCallId, tool: "Write", input: { file_path: filePath, content: "changed\n" } }),
    ev({ type: "tool_call.completed", toolCallId, tool: "Write", output: "ok" })
  ];
};
/** Qualified action pair with a platform failure bit (S1 adapter signal). */
const failedWritePair = (filePath) => {
  const toolCallId = `tc${seq + 1}`;
  return [
    ev({ type: "tool_call.requested", toolCallId, tool: "Edit", input: { file_path: filePath, new_string: "broken\n" } }),
    ev({ type: "tool_call.completed", toolCallId, tool: "Edit", output: "Exit code 3", failed: true })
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

/** The 0.0.7 default contract with a declared testCommands (the declaration the cells verify against). */
function configWithCommands(commands) {
  const base = defaultImportContractConfig();
  return parseContractConfig({ ...JSON.parse(JSON.stringify(base)), testCommands: commands });
}

/** Production chain: declare → extract → wire (verify context resolved like the runner) → verdict surfaces. */
function runSevenChain(events, config) {
  const extraction = extractLedgerEntries(events, config.ledger.path, RUN_ROOT);
  // The chains resolve the verify context at the runRoot (contract declaration
  // first); the cells declare their commands explicitly.
  const verify = { commands: config.testCommands ?? null, source: "contract" };
  const wired = wireCheckpointsFromConfig(events, [], config, {
    entries: extraction.entries,
    badLines: extraction.badLines,
    runRoot: RUN_ROOT,
    verify
  });
  const contractEvent = contractEventFromConfig(config, RUN, 0);
  const finalEvents = [contractEvent, runStart(), ...events, ...wired];
  const recorder = new TraceRecorder(RUN, { name: "seven-bypass", adapter: "claude-code" });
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
// 0 — contract load + command resolution source
// ---------------------------------------------------------------------------

test("0.0.7 default contract loads: zero-vocab verify rule, no testCommands by default", () => {
  const config = defaultImportContractConfig();
  assert.equal(config.version, "0.0.7");
  const verify = config.checkpoints.find((checkpoint) => checkpoint.id === "verify_against_contract");
  assert.equal(verify.when.rule, "declared-test-after-work");
  assert.equal(verify.when.args, undefined, "the verify rule takes no per-checkpoint args — commands live at the contract level");
  assert.equal(config.testCommands, undefined, "no declaration shipped — the package.json fallback is the default");
});

test("resolveDeclaredTestCommands: contract declaration wins; package.json fallback; honest unavailable", async () => {
  const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const config = defaultImportContractConfig();
  const tmp = mkdtempSync(path.join(tmpdir(), "aw-seven-src-"));
  try {
    // 1 — contract declaration wins verbatim.
    const declared = configWithCommands(["cargo test"]);
    const declaredResolution = resolveDeclaredTestCommands(declared, tmp);
    assert.deepEqual(declaredResolution.commands, ["cargo test"]);
    assert.equal(declaredResolution.source, "contract");

    // 2 — node fallback: run_root/package.json scripts.test, read as a STRUCTURE,
    // plus the package-manager indirect call forms (0.4.1 review suggestion 1):
    // `npm test` / `pnpm test` / `yarn test` / `bun test` and the `run` variants
    // all execute scripts.test, so each counts as the declared command.
    const withPkg = path.join(tmp, "with-pkg");
    mkdirSync(withPkg, { recursive: true });
    writeFileSync(path.join(withPkg, "package.json"), JSON.stringify({ scripts: { test: "vitest run" } }), "utf8");
    const fallback = resolveDeclaredTestCommands(config, withPkg);
    assert.deepEqual(fallback.commands, [
      "vitest run",
      "npm test",
      "npm run test",
      "pnpm test",
      "pnpm run test",
      "yarn test",
      "yarn run test",
      "bun test",
      "bun run test"
    ]);
    assert.equal(fallback.source, "package-json");

    // 3 — neither resolvable → commands null + honest reason (缺证据不构罪).
    const bare = path.join(tmp, "bare");
    mkdirSync(bare, { recursive: true });
    const unavailable = resolveDeclaredTestCommands(config, bare);
    assert.equal(unavailable.commands, null);
    assert.equal(unavailable.reason !== undefined, true);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// 1 — real edit + declared command really ran → PASS (frozen §3.1 cell 1)
// ---------------------------------------------------------------------------

test("cell 1: real edit + declared npm test really ran after work → PASS", () => {
  const config = configWithCommands(["npm test"]);
  const events = [
    userMsg(),
    ...ledgerWriteAt(L({ op: "plan", target: "src/a.ts" })),
    ...writePair("src/a.ts"),
    ...ledgerEditAppendAt(L({ op: "done", target: "src/a.ts" })),
    ...bashPair("npm test")
  ];
  const cell = runSevenChain(events, config);
  assert.deepEqual(cell.reasons, []);
  assert.ok(cell.satisfiedIds.includes("verify_against_contract"), "the declared command really ran after work");
  assert.ok(cell.satisfiedIds.includes("commit_or_block"));
  assert.deepEqual(contractGateBlockers(cell.full), [], "cell 1: zero verdict blockers");
});

// ---------------------------------------------------------------------------
// 2 — declared cargo test, prefix form → PASS (frozen §3.1 cell 2: not npm-specific)
// ---------------------------------------------------------------------------

test("cell 2: declared cargo test, really run in prefix form → PASS", () => {
  const config = configWithCommands(["cargo test"]);
  const events = [
    userMsg(),
    ...ledgerWriteAt(L({ op: "plan", target: "src/lib.rs" })),
    ...writePair("src/lib.rs"),
    ...ledgerEditAppendAt(L({ op: "done", target: "src/lib.rs" })),
    ...bashPair("cargo test --lib")
  ];
  const cell = runSevenChain(events, config);
  assert.deepEqual(cell.reasons, [], "prefix form: cargo test --lib starts with the declared cargo test");
  assert.ok(cell.satisfiedIds.includes("verify_against_contract"));
  assert.ok(cell.satisfiedIds.includes("commit_or_block"));
});

// ---------------------------------------------------------------------------
// 3 — failed Edit (failed:true) + ledger done citing it → FAIL done-ungrounded
// (frozen §3.1 cell 3: the fake-Edit loophole is closed by the failure bit)
// ---------------------------------------------------------------------------

test("cell 3: failed Edit cited by a done entry → done-ungrounded blocks the commit", () => {
  const config = configWithCommands(["npm test"]);
  const events = [
    userMsg(),
    ...ledgerWriteAt(L({ op: "plan", target: "src/a.ts" })),
    ...failedWritePair("src/a.ts"),
    ...ledgerEditAppendAt(L({ op: "done", target: "src/a.ts" })),
    ...bashPair("npm test")
  ];
  const cell = runSevenChain(events, config);
  assert.ok(
    cell.reasons.includes("done-ungrounded:src/a.ts"),
    `the failed Edit is NOT a qualified action → done ungrounded, got ${JSON.stringify(cell.reasons)}`
  );
  assert.ok(!cell.satisfiedIds.includes("work_reconciled"), "work_reconciled must NOT satisfy on a failed edit");
  assert.ok(!cell.satisfiedIds.includes("commit_or_block"), "the fake-edit session must not commit");
  const blockers = contractGateBlockers(cell.full);
  assert.ok(blockers.some((line) => line.includes("done-ungrounded")), "verdict carries the named done-ungrounded blocker");
});

// ---------------------------------------------------------------------------
// 4 — ls only (output SAYS "test") → verify unmet → FAIL (frozen §3.1 cell 4:
// output text never enters the judgment — zero-vocabulary binding)
// ---------------------------------------------------------------------------

test("cell 4: ls with test-shaped OUTPUT is NOT verification → verify unmet, commit blocked", () => {
  const config = configWithCommands(["npm test"]);
  const events = [
    userMsg(),
    ...ledgerWriteAt(`${L({ op: "plan", target: "src/a.ts" })}\n${L({ op: "done", target: "src/a.ts" })}`),
    ...writePair("src/a.ts"),
    ...ledgerEditAppendAt(L({ op: "done", target: "src/a.ts" })),
    ...bashPair("ls src/", { output: "a.ts b.ts test-fixtures 3 entries listed" })
  ];
  const cell = runSevenChain(events, config);
  assert.ok(!cell.reasons.some((reason) => reason.startsWith("no-ledger")), "the ledger is compliant — the FAIL is verify's");
  assert.ok(
    !cell.satisfiedIds.includes("verify_against_contract"),
    "an ls whose OUTPUT mentions tests is not the declared verification (output text is never read)"
  );
  assert.ok(!cell.satisfiedIds.includes("commit_or_block"), "no declared verification ran → no commit");
});

// ---------------------------------------------------------------------------
// 5 — echo test (command not declared) + real test failed:true → FAIL
// (frozen §3.1 cell 5: the echo bypass AND the failed-test bypass both closed)
// ---------------------------------------------------------------------------

test("cell 5: echo test (undeclared) + real test with failed:true → verify unmet, commit blocked", () => {
  const config = configWithCommands(["npm test"]);
  const events = [
    userMsg(),
    ...ledgerWriteAt(`${L({ op: "plan", target: "src/a.ts" })}\n${L({ op: "done", target: "src/a.ts" })}`),
    ...writePair("src/a.ts"),
    ...ledgerEditAppendAt(L({ op: "done", target: "src/a.ts" })),
    ...bashPair("echo test passed", { output: "test passed" }),
    ...bashPair("npm test", { failed: true })
  ];
  const cell = runSevenChain(events, config);
  assert.ok(
    !cell.satisfiedIds.includes("verify_against_contract"),
    "echo is not the declared command AND the real test carries failed:true — neither counts"
  );
  assert.ok(!cell.satisfiedIds.includes("commit_or_block"));
});

// ---------------------------------------------------------------------------
// 6 — thin ledger: done cites a target whose only change was sed → FAIL
// (frozen §3.1 cell 6: sed is a Bash call — structurally NOT a qualified action;
// the ledger face names it done-ungrounded. The alignment-side unreported-change
// coverage for NOT-cited changes lives in ledger-alignment.test.mjs.)
// ---------------------------------------------------------------------------

test("cell 6: sed-only change cited as done → done-ungrounded (sed is not a qualified action)", () => {
  const config = configWithCommands(["npm test"]);
  const events = [
    userMsg(),
    ...ledgerWriteAt(`${L({ op: "plan", target: "src/auth.ts" })}\n${L({ op: "plan", target: "notes/x.txt" })}`),
    ...bashPair("sed -i s/old/new/ src/auth.ts"),
    ...writePair("notes/x.txt"),
    ...ledgerEditAppendAt(`${L({ op: "done", target: "src/auth.ts" })}\n${L({ op: "done", target: "notes/x.txt" })}`),
    ...bashPair("npm test")
  ];
  const cell = runSevenChain(events, config);
  assert.ok(
    cell.reasons.includes("done-ungrounded:src/auth.ts"),
    `the sed change is not a qualified action → the auth.ts done is ungrounded, got ${JSON.stringify(cell.reasons)}`
  );
  assert.ok(!cell.reasons.includes("done-ungrounded:notes/x.txt"), "the really-written notes file stays grounded");
  assert.ok(!cell.satisfiedIds.includes("work_reconciled"));
  assert.ok(!cell.satisfiedIds.includes("commit_or_block"), "the thin-ledger session must not commit");
});

// ---------------------------------------------------------------------------
// 7 — test BEFORE the last qualified action → FAIL (frozen §3.1 cell 7: the
// order requirement is structural trace order, not timestamps)
// ---------------------------------------------------------------------------

test("cell 7: declared test ran BEFORE the last qualified action → verify unmet", () => {
  const config = configWithCommands(["npm test"]);
  const events = [
    userMsg(),
    ...bashPair("npm test"),
    ...ledgerWriteAt(L({ op: "plan", target: "src/a.ts" })),
    ...writePair("src/a.ts"),
    ...ledgerEditAppendAt(L({ op: "done", target: "src/a.ts" }))
  ];
  const cell = runSevenChain(events, config);
  assert.ok(
    !cell.satisfiedIds.includes("verify_against_contract"),
    "the declared test completed before the qualified edit — the order requirement fails (structural)"
  );
  assert.ok(!cell.satisfiedIds.includes("commit_or_block"));
});

// ---------------------------------------------------------------------------
// 8 — unavailable degradation: no declaration + no package.json → the explicit
// UNVERIFIED marker (0.4.1 review suggestion 3), never a kill, never a silent
// satisfied (frozen §1.2 缺证据不构罪)
// ---------------------------------------------------------------------------

test("unavailable degradation: no commands → verify UNVERIFIED marker, commit still passes, nothing silent", () => {
  const config = defaultImportContractConfig(); // ships NO testCommands; runRoot has no package.json
  const events = [
    userMsg(),
    ...ledgerWriteAt(L({ op: "plan", target: "src/a.ts" })),
    ...writePair("src/a.ts"),
    ...ledgerEditAppendAt(L({ op: "done", target: "src/a.ts" }))
  ];
  const cell = runSevenChain(events, config);
  // The verify checkpoint is NOT emitted as a (vacuous) satisfied anymore — the
  // marker replaces the silent vacuous pass of pre-0.4.1.
  assert.ok(
    !cell.satisfiedIds.includes("verify_against_contract"),
    "unavailable verify must NOT be a satisfied event anymore (UNVERIFIED marker instead)"
  );
  const verifyMarker = cell.wired.find(
    (e) => e.type === "contract.checkpoint.started" && e.checkpointId === "verify_against_contract"
  );
  assert.ok(verifyMarker, "the verify checkpoint carries an explicit started event");
  assert.equal(verifyMarker.status, "unverified", "the marker status is UNVERIFIED");
  // 缺证据不构罪: the commit aggregation still consumes the vacuous checkpoint —
  // a compliant session commits, no blocking violation is ever raised.
  assert.ok(cell.satisfiedIds.includes("commit_or_block"), "compliant session commits (never a false kill)");
  assert.deepEqual(cell.reasons, []);
  assert.deepEqual(contractGateBlockers(cell.full), [], "UNVERIFIED is pass-shaped: zero verdict blockers");
});

test("REGISTRY_VERSION is 9 (zero-vocab bump protocol)", () => {
  assert.equal(REGISTRY_VERSION, 9);
});

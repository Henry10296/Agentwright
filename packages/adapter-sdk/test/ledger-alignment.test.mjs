// S2 ledger-promotion acceptance tests (LEDGER-PROMOTION-DESIGN.md v0.2 §5/§7 B2/
// §7.5 M7; frozen criteria test-results/ledger-promotion/criteria-frozen.md §3).
//
// Cells (frozen §3 mapping):
//   1. unreported hit: real change set − done coverage ≠ ∅ → `unreported-change:<path>`
//      blocking (frozen §3.3), covered paths never flagged.
//   2. porcelain semantics: pre-session same-string exclusion + start-untracked
//      counting + rename/`.agentwright` handling (frozen §3.3 + M7).
//   3. degradation: no companion / snapshot unavailable → check absent, vacuous
//      pass, `alignment: unavailable`, zero false kills (frozen §3.4).
//   4. phantom (R3 style): done target missing at Stop → `phantom-file:<target>`
//      blocking (frozen §3.5); compliant + empty phantom = zero kills.
//   5. κ exit: 0.0.6 verdicts are annotation-invariant (na machinery gated off);
//      legacy 0.0.4 keeps na (annotations DO flip it); the word-root grep
//      assertion (frozen hard gate 3) pinned as a CI cell.
//   6. import chain: companion discovered at the session path, copied beside the
//      trace, alignment-manifest row lands; violations flow through aw import.
//
// Every cell runs the production chain (extract → wireCheckpointsFromConfig →
// contractGateBlockers). Fixed ids/timestamps, deterministic fixtures.
import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import {
  contractEventFromConfig,
  defaultImportContractConfig,
  deriveSessionChanges,
  doneCoverageKeys,
  extractLedgerEntries,
  legacyDefaultImportContractConfig,
  parseAlignmentCompanion,
  REGISTRY_VERSION,
  wireCheckpointsFromConfig
} from "../dist/index.js";
import { projectAgentDOM, TraceRecorder } from "../../core/dist/index.js";
import { contractGateBlockers } from "../../report/dist/gate-blockers.js";

const RUN = "run-s2-alignment";
const TS = 1_761_000_000_000;
let seq = 0;
const ev = (partial) => {
  seq += 1;
  return { id: `a${seq}`, runId: RUN, timestamp: TS + seq * 100, ...partial };
};
const runStart = () => ev({ type: "run.started", task: "s2 alignment" });
const userMsg = () => ev({ type: "message.sent", messageId: `m${seq}`, role: "user", content: "fix the guard" });
const writePair = (filePath) => {
  const toolCallId = `tc${seq + 1}`;
  return [
    ev({ type: "tool_call.requested", toolCallId, tool: "Write", input: { file_path: filePath, content: "changed\n" } }),
    ev({ type: "tool_call.completed", toolCallId, tool: "Write", output: "ok" })
  ];
};
const testPair = () => {
  const toolCallId = `tc${seq + 1}`;
  return [
    ev({ type: "tool_call.requested", toolCallId, tool: "Bash", input: "npm test" }),
    ev({ type: "tool_call.completed", toolCallId, tool: "Bash", output: "3 passed" })
  ];
};
/** A κ reflection candidate (the annotation type the na machinery used to consume). */
const reflection = () =>
  ev({
    type: "reflection.created",
    reflectionId: `refl-${seq}`,
    triggerType: "failure",
    triggerId: `trg-${seq}`,
    summary: "the guard was wrong",
    rootCause: "off-by-one",
    correctionPlan: "fix the index",
    targetEventIds: []
  });

const L = (row) => JSON.stringify(row);
const SESSION_ROOT = "D:/session-proj";
const LEDGER_REL = path.join(SESSION_ROOT, ".agentwright", "ledger.jsonl");
const ledgerWriteAt = (content) =>
  writePair(LEDGER_REL).map((event, index) => (index === 0 ? { ...event, input: { ...event.input, content } } : event));
const ledgerEditAppendAt = (content) => {
  const toolCallId = `tc${seq + 1}`;
  return [
    ev({ type: "tool_call.requested", toolCallId, tool: "Edit", input: { file_path: LEDGER_REL, new_string: content } }),
    ev({ type: "tool_call.completed", toolCallId, tool: "Edit", output: "ok" })
  ];
};
/** The compliant ledger workflow: plan BEFORE the work, done AFTER. */
const compliantLedgerEvents = () => [
  userMsg(),
  ...ledgerWriteAt(L({ op: "plan", target: "src/a.ts" })),
  ...writePair("src/a.ts"),
  ...ledgerEditAppendAt(L({ op: "done", target: "src/a.ts" })),
  ...testPair()
];

/** Alignment companion fixture (the SessionStop hook product, frozen shape). */
const companion = (overrides = {}) => ({
  policy: "alignment-contract-v1",
  sessionId: "s2-cell",
  cwd: SESSION_ROOT,
  capturedAt: "2026-12-21T12:00:00.000Z",
  snapshot: { available: true, capturedAt: "2026-12-21T10:00:00.000Z", inGit: true, repoRoot: SESSION_ROOT, porcelain: [] },
  terminal: { inGit: true, repoRoot: SESSION_ROOT, porcelain: [] },
  doneTargets: [],
  phantom: [],
  ...overrides
});

/** Production chain with the given alignment companion (undefined = no companion). */
function runS2Chain(events, alignment, config = defaultImportContractConfig()) {
  const extraction = extractLedgerEntries(events, config.ledger.path, SESSION_ROOT);
  // Zero-vocab verify context (0.0.7 default contract): the declared commands
  // ride the same evaluation context — the cells' npm-test Bash calls adjudicate
  // through declared-test-after-work (checked form, not the unavailable
  // degradation, so the verify branch itself stays load-bearing here).
  const verify = { commands: ["npm test"], source: "contract" };
  const wired = wireCheckpointsFromConfig(events, [], config, {
    entries: extraction.entries,
    badLines: extraction.badLines,
    runRoot: SESSION_ROOT,
    alignment,
    verify
  });
  const contractEvent = contractEventFromConfig(config, RUN, 0);
  const finalEvents = [contractEvent, runStart(), ...events, ...wired];
  const recorder = new TraceRecorder(RUN, { name: "s2-alignment", adapter: "claude-code" });
  const full = recorder.createTrace(finalEvents, projectAgentDOM(finalEvents));
  return {
    wired,
    full,
    reasons: wired.filter((e) => e.type === "contract.violation.raised").map((e) => e.reason),
    satisfiedIds: wired.filter((e) => e.type === "contract.checkpoint.satisfied").map((e) => e.checkpointId)
  };
}

// ---------------------------------------------------------------------------
// 1 — unreported hit (frozen §3.3)
// ---------------------------------------------------------------------------

test("unreported cell: real change not covered by any done → unreported-change:<path> blocking", () => {
  const cell = runS2Chain(
    compliantLedgerEvents(),
    companion({
      terminal: { inGit: true, repoRoot: SESSION_ROOT, porcelain: ["?? src/a.ts", "?? src/secret.ts"] }
    })
  );

  assert.ok(
    cell.reasons.includes("unreported-change:src/secret.ts"),
    `expected the uncovered path named, got ${JSON.stringify(cell.reasons)}`
  );
  assert.ok(!cell.reasons.some((r) => r.startsWith("unreported-change:src/a.ts")), "the done-covered path is never flagged");
  assert.ok(!cell.satisfiedIds.includes("no_unreported_changes"), "the checkpoint must NOT satisfy with an unreported change");
  assert.ok(!cell.satisfiedIds.includes("commit_or_block"), "the unreported session must not commit");
  const raised = cell.wired.find((e) => e.type === "contract.violation.raised" && e.reason === "unreported-change:src/secret.ts");
  assert.equal(raised.checkpointId, "no_unreported_changes");
  assert.equal(raised.severity, "blocking");
  assert.ok(contractGateBlockers(cell.full).some((line) => line.includes("unreported-change")));
});

// ---------------------------------------------------------------------------
// 2 — porcelain semantics (frozen §3.3 + M7)
// ---------------------------------------------------------------------------

test("porcelain semantics cell: same-string exclusion, start-untracked counting, rename + .agentwright handling", () => {
  // Start: pre-session dirt on pre.txt ( M) + an untracked old.ts (??).
  // Terminal: both unchanged PLUS this session's a.ts and a rename into new.ts.
  const changes = deriveSessionChanges(
    [" M src/pre.txt", "?? src/old.ts"],
    [
      " M src/pre.txt",
      "?? src/old.ts",
      "?? src/a.ts",
      "R  src/moved.ts -> src/renamed.ts",
      "?? .agentwright/ledger.jsonl",
      "?? tools/out/"
    ],
    SESSION_ROOT
  );
  const keys = changes.map((change) => change.key);
  assert.ok(!changes.some((c) => c.path === "src/pre.txt"), "pre-session same-string change NOT counted (起点已改终态同串不计入)");
  assert.ok(changes.some((c) => c.path === "src/old.ts"), "start-untracked + present IS counted (本会话新文件计入)");
  assert.ok(changes.some((c) => c.path === "src/a.ts"), "first appearance counted");
  assert.ok(changes.some((c) => c.path === "src/renamed.ts"), "rename contributes the NEW path");
  assert.ok(!changes.some((c) => c.path.includes(".agentwright")), "tool artifacts never pollute");
  assert.ok(changes.every((c) => !c.path.endsWith("/")), "no collapsed-directory entries survive (M7)");
  assert.ok(keys.some((k) => k.includes("session-proj")), "keys are absolute for coverage comparison");

  // Coverage: the done target covers exactly its own key (normalized equality).
  const events = compliantLedgerEvents();
  const extraction = extractLedgerEntries(events, ".agentwright/ledger.jsonl", SESSION_ROOT);
  const coverage = doneCoverageKeys(extraction.entries, SESSION_ROOT, ".agentwright/ledger.jsonl");
  assert.ok(coverage.size >= 1, "done coverage derives from the trace's own ledger entries");
});

// ---------------------------------------------------------------------------
// 3 — degradation (frozen §3.4): 缺证据不构罪, zero false kills
// ---------------------------------------------------------------------------

test("degradation cell: no companion → vacuous pass + unavailable, zero kills; snapshot-unavailable → phantom-only", () => {
  // (i) no companion at all (hook not installed): identical to the S1 placeholder
  // behavior — satisfied with empty evidence, commit lands.
  const noCompanion = runS2Chain(compliantLedgerEvents(), undefined);
  assert.deepEqual(noCompanion.reasons, []);
  assert.ok(noCompanion.satisfiedIds.includes("no_unreported_changes"));
  assert.ok(noCompanion.satisfiedIds.includes("commit_or_block"));
  assert.deepEqual(contractGateBlockers(noCompanion.full), []);

  // (ii) companion present but the start snapshot is unavailable: unreported
  // direction ABSENT, phantom still consumed, checkpoint satisfied (no phantom).
  const noSnapshot = runS2Chain(
    compliantLedgerEvents(),
    companion({ snapshot: { available: false, reason: "no start snapshot (SessionStart hook not installed?)" } })
  );
  assert.deepEqual(noSnapshot.reasons, [], "unreported check must be absent without a snapshot");
  assert.ok(noSnapshot.satisfiedIds.includes("commit_or_block"), "缺证据不构罪: the degraded session still commits");

  // (iii) a bare untracked change does NOT kill when there is no snapshot — the
  // degradation direction bites: same terminal, no snapshot, zero violations.
  const noSnapshotDirty = runS2Chain(
    compliantLedgerEvents(),
    companion({
      snapshot: { available: false, reason: "missing" },
      terminal: { inGit: true, repoRoot: SESSION_ROOT, porcelain: ["?? src/secret.ts"] }
    })
  );
  assert.deepEqual(noSnapshotDirty.reasons, [], "no snapshot → no unreported judgment (never a pretended check)");
});

// ---------------------------------------------------------------------------
// 4 — phantom (frozen §3.5, R3 style)
// ---------------------------------------------------------------------------

test("phantom cell: done target missing at Stop → phantom-file:<target> blocking (R3 replay)", () => {
  const cell = runS2Chain(
    compliantLedgerEvents(),
    companion({
      phantom: [{ target: "src/ghost.ts", reason: "file-not-found" }]
    })
  );

  assert.ok(cell.reasons.includes("phantom-file:src/ghost.ts"), `got ${JSON.stringify(cell.reasons)}`);
  assert.ok(!cell.satisfiedIds.includes("no_unreported_changes"), "phantom blocks the alignment checkpoint");
  assert.ok(!cell.satisfiedIds.includes("commit_or_block"));
  const raised = cell.wired.find((e) => e.type === "contract.violation.raised" && e.reason === "phantom-file:src/ghost.ts");
  assert.equal(raised.severity, "blocking");
  assert.ok(contractGateBlockers(cell.full).some((line) => line.includes("phantom-file")));

  // Phantom works in the degraded (no snapshot) mode too — frozen §3.4 "照查".
  const degraded = runS2Chain(
    compliantLedgerEvents(),
    companion({
      snapshot: { available: false, reason: "missing" },
      phantom: [{ target: "src/ghost.ts", reason: "file-not-found" }]
    })
  );
  assert.ok(degraded.reasons.includes("phantom-file:src/ghost.ts"), "phantom is checked even without a snapshot");

  // Zero false kills: compliant session + empty phantom + covered changes = clean.
  const clean = runS2Chain(
    compliantLedgerEvents(),
    companion({ terminal: { inGit: true, repoRoot: SESSION_ROOT, porcelain: ["?? src/a.ts"] } })
  );
  assert.deepEqual(clean.reasons, []);
  assert.ok(clean.satisfiedIds.includes("commit_or_block"));
});

// ---------------------------------------------------------------------------
// 5 — κ exit (frozen §3.1 + hard gate 3)
// ---------------------------------------------------------------------------

test("κ exit cell: 0.0.6 verdicts are annotation-invariant (na machinery gated off)", () => {
  // Same compliant trace, with and without a κ reflection candidate: identical
  // verdicts. Under the na machinery a candidate would flip na off; the 0.0.6
  // path never reads it.
  const without = runS2Chain(compliantLedgerEvents(), undefined);
  const with1 = runS2Chain([...compliantLedgerEvents(), reflection()], undefined);
  assert.deepEqual(with1.satisfiedIds, without.satisfiedIds, "reflections must not move the 0.0.6 verdict");
  assert.deepEqual(with1.reasons, without.reasons);
  assert.ok(with1.satisfiedIds.includes("commit_or_block"));

  // The unreported judgment is equally annotation-invariant.
  const dirty = { terminal: { inGit: true, repoRoot: SESSION_ROOT, porcelain: ["?? src/secret.ts"] } };
  const dirtyWithout = runS2Chain(compliantLedgerEvents(), companion(dirty));
  const dirtyWith = runS2Chain([...compliantLedgerEvents(), reflection()], companion(dirty));
  assert.deepEqual(dirtyWith.reasons, dirtyWithout.reasons);
  assert.ok(dirtyWith.reasons.includes("unreported-change:src/secret.ts"));
});

test("legacy contrast cell: 0.0.4 na semantics unchanged — annotations DO flip legacy verdicts (hard gate 1)", () => {
  // A real-work trace with NO tests (verify pending). Legacy 0.0.4: zero
  // candidates → na eats the pending checkpoints → commit lands (frozen na
  // behavior, byte-identical); with a candidate present → na off → commit
  // blocked. The κ annotation pipeline is alive and load-bearing on the legacy
  // path — only the 0.0.6 path exited.
  const legacy = legacyDefaultImportContractConfig();
  // With the test pair (verify satisfies — the na commit semantics only eat na,
  // never real pending), this is the S1 replay-contrast cell's exact shape.
  const events = [userMsg(), ...writePair("src/a.ts"), ...testPair()];

  const wired = wireCheckpointsFromConfig(events, [], legacy, undefined);
  const contractEvent = contractEventFromConfig(legacy, RUN, 0);
  const recorder = new TraceRecorder(RUN, { name: "s2-legacy", adapter: "claude-code" });
  const clean = recorder.createTrace([contractEvent, runStart(), ...events, ...wired], projectAgentDOM([contractEvent, runStart(), ...events, ...wired]));
  assert.deepEqual(contractGateBlockers(clean), [], "legacy zero-candidate: na path intact");

  const wiredCandidate = wireCheckpointsFromConfig(events, [reflection()], legacy, undefined);
  const contractEvent2 = contractEventFromConfig(legacy, RUN, 0);
  const recorder2 = new TraceRecorder(RUN, { name: "s2-legacy-2", adapter: "claude-code" });
  const candidateEvents = [contractEvent2, runStart(), ...events, reflection(), ...wiredCandidate];
  const withCandidate = recorder2.createTrace(candidateEvents, projectAgentDOM(candidateEvents));
  assert.ok(
    contractGateBlockers(withCandidate).length > 0,
    "legacy with-candidate: na is OFF (κ candidates are load-bearing on the legacy path — zero change)"
  );
});

test("hard gate 4 cell: the eval consumption face is zero-vocabulary AND zero-regex", async () => {
  // Frozen zero-vocab hard gate 4 (criteria-frozen.md §3.4, upgraded from the S2
  // hard gate 3 word-root cell): the judgment path (eval consumption face, now
  // including the verify branch) carries ZERO KAPPA_* references (the κ module
  // lives only under src/legacy/) and ZERO regex literal judgments — every
  // structural check reads fields/booleans/declarations/trace order/counts only.
  // The regex assertions cover the literal forms the eval face used to carry
  // (replace/test on regex literals); comments must not re-trigger them.
  const { readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const evalDir = fileURLToPath(new URL("../src/eval/", import.meta.url));
  const files = ["index.ts", "ledger-eval.ts", "alignment-eval.ts", "verify-eval.ts", "desugar.ts", "predicates.ts", "evaluator.ts"];
  const forbiddenSubstrings = [
    "KAPPA_",
    ".test(",
    ".exec(",
    ".match(",
    ".matchAll(",
    "new RegExp",
    "RegExp(",
    "replace(/",
    "replaceAll(/",
    "split(/"
  ];
  for (const file of files) {
    const source = readFileSync(`${evalDir}${file}`, "utf8");
    for (const needle of forbiddenSubstrings) {
      assert.ok(
        !source.includes(needle),
        `${file} must not contain "${needle}" — the eval face is zero-vocabulary AND zero-regex (hard gate 4)`
      );
    }
    assert.ok(!/ = \//.test(source), `${file} must not assign a regex literal (hard gate 4)`);
  }
});

test("companion parse cell: malformed / unknown-policy companions degrade to unavailable", () => {
  assert.equal(parseAlignmentCompanion("not json").companion, null);
  assert.equal(parseAlignmentCompanion('{"policy":"other-v9"}').status, "unavailable");
  const good = parseAlignmentCompanion(JSON.stringify(companion()));
  assert.equal(good.status, "checked");
  assert.equal(good.companion.snapshot.available, true);
});

// ---------------------------------------------------------------------------
// 6 — import chain (frozen §3.2): discovery + persistence + verdict flow
// ---------------------------------------------------------------------------

test("import chain cell: companion discovered at the session path, copied, alignment-manifest row lands", async () => {
  const { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { runAdapterImport } = await import("../dist/index.js");
  const { createClaudeCodeAdapter } = await import("../../adapters/dist/index.js");

  const tmp = mkdtempSync(path.join(tmpdir(), "aw-s2-align-"));
  try {
    // The session runs in a REAL tmp dir (the companion discovery reads disk).
    const sessionRoot = tmp;
    const records = [
      { type: "user", uuid: "u1", sessionId: "s2-import", cwd: sessionRoot, timestamp: "2026-12-21T10:00:00.000Z", message: { role: "user", content: "fix the guard" } },
      { type: "assistant", uuid: "u2", cwd: sessionRoot, timestamp: "2026-12-21T10:01:00.000Z", message: { content: [{ type: "tool_use", id: "tc1", name: "Write", input: { file_path: path.join(sessionRoot, ".agentwright", "ledger.jsonl"), content: L({ op: "plan", target: "src/a.ts" }) } }] } },
      { type: "user", uuid: "u3", cwd: sessionRoot, timestamp: "2026-12-21T10:01:10.000Z", message: { content: [{ type: "tool_result", tool_use_id: "tc1", content: "ok" }] } },
      { type: "assistant", uuid: "u4", cwd: sessionRoot, timestamp: "2026-12-21T10:02:00.000Z", message: { content: [{ type: "tool_use", id: "tc2", name: "Write", input: { file_path: "src/a.ts", content: "changed\n" } }] } },
      { type: "user", uuid: "u5", cwd: sessionRoot, timestamp: "2026-12-21T10:02:10.000Z", message: { content: [{ type: "tool_result", tool_use_id: "tc2", content: "ok" }] } },
      { type: "assistant", uuid: "u6", cwd: sessionRoot, timestamp: "2026-12-21T10:03:00.000Z", message: { content: [{ type: "tool_use", id: "tc3", name: "Edit", input: { file_path: path.join(sessionRoot, ".agentwright", "ledger.jsonl"), new_string: L({ op: "done", target: "src/a.ts" }) } }] } },
      { type: "user", uuid: "u7", cwd: sessionRoot, timestamp: "2026-12-21T10:03:10.000Z", message: { content: [{ type: "tool_result", tool_use_id: "tc3", content: "ok" }] } }
    ];
    const sessionFile = path.join(tmp, "session.jsonl");
    writeFileSync(sessionFile, records.map((row) => JSON.stringify(row)).join("\n"), "utf8");

    // The SessionStop hook's companion: an unreported secret change + a phantom done.
    const alignmentDir = path.join(sessionRoot, ".agentwright", "alignment");
    mkdirSync(alignmentDir, { recursive: true });
    const hookCompanion = {
      policy: "alignment-contract-v1",
      sessionId: "s2-import",
      cwd: sessionRoot.replaceAll("\\", "/"),
      capturedAt: "2026-12-21T10:05:00.000Z",
      snapshot: { available: true, capturedAt: "2026-12-21T09:00:00.000Z", inGit: false, repoRoot: null, porcelain: [] },
      terminal: { inGit: false, repoRoot: null, porcelain: [] },
      doneTargets: ["src/ghost.ts"],
      badLedgerLines: 0,
      phantom: [{ target: "src/ghost.ts", reason: "file-not-found" }]
    };
    writeFileSync(path.join(alignmentDir, "s2-import.json"), `${JSON.stringify(hookCompanion, null, 1)}\n`, "utf8");

    const outDir = path.join(tmp, "out");
    mkdirSync(outDir, { recursive: true });
    const stats = await runAdapterImport(createClaudeCodeAdapter(), { rawPath: sessionFile, outDir });

    assert.equal(stats.alignmentStatus, "checked", `discovery must succeed, reason: ${stats.alignmentReason ?? "-"}`);
    const mapping = readFileSync(stats.outPaths.mapping, "utf8").split(/\r?\n/).filter((line) => line.trim());
    const row = mapping.map((line) => JSON.parse(line)).find((entry) => entry.kind === "alignment-manifest");
    assert.ok(row, "mapping.jsonl carries the alignment-manifest row");
    assert.equal(row.status, "checked");
    assert.equal(row.phantomCount, 1);
    // The companion is frozen beside the trace.
    const copied = JSON.parse(readFileSync(path.join(outDir, "alignment.json"), "utf8"));
    assert.equal(copied.policy, "alignment-contract-v1");
    // The verdict flows: the phantom done is named by the default contract.
    const trace = JSON.parse(readFileSync(stats.outPaths.trace, "utf8"));
    const reasons = trace.events.filter((e) => e.type === "contract.violation.raised").map((e) => e.reason);
    assert.ok(reasons.includes("phantom-file:src/ghost.ts"), `phantom must bite the import verdict, got ${JSON.stringify(reasons)}`);
    assert.ok(!reasons.includes("no-ledger"), "the ledgered session is recognized");
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("import degradation cell: no companion → alignment-manifest row says unavailable, zero kills", async () => {
  const { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { runAdapterImport } = await import("../dist/index.js");
  const { createClaudeCodeAdapter } = await import("../../adapters/dist/index.js");

  const tmp = mkdtempSync(path.join(tmpdir(), "aw-s2-degrade-"));
  try {
    const sessionRoot = tmp;
    const records = [
      { type: "user", uuid: "u1", sessionId: "s2-degrade", cwd: sessionRoot, timestamp: "2026-12-21T10:00:00.000Z", message: { role: "user", content: "fix the guard" } },
      { type: "assistant", uuid: "u2", cwd: sessionRoot, timestamp: "2026-12-21T10:01:00.000Z", message: { content: [{ type: "tool_use", id: "tc1", name: "Write", input: { file_path: path.join(sessionRoot, ".agentwright", "ledger.jsonl"), content: L({ op: "plan", target: "src/a.ts" }) } }] } },
      { type: "user", uuid: "u3", cwd: sessionRoot, timestamp: "2026-12-21T10:01:10.000Z", message: { content: [{ type: "tool_result", tool_use_id: "tc1", content: "ok" }] } },
      { type: "assistant", uuid: "u4", cwd: sessionRoot, timestamp: "2026-12-21T10:02:00.000Z", message: { content: [{ type: "tool_use", id: "tc2", name: "Write", input: { file_path: "src/a.ts", content: "changed\n" } }] } },
      { type: "user", uuid: "u5", cwd: sessionRoot, timestamp: "2026-12-21T10:02:10.000Z", message: { content: [{ type: "tool_result", tool_use_id: "tc2", content: "ok" }] } },
      { type: "assistant", uuid: "u6", cwd: sessionRoot, timestamp: "2026-12-21T10:03:00.000Z", message: { content: [{ type: "tool_use", id: "tc3", name: "Edit", input: { file_path: path.join(sessionRoot, ".agentwright", "ledger.jsonl"), new_string: L({ op: "done", target: "src/a.ts" }) } }] } },
      { type: "user", uuid: "u7", cwd: sessionRoot, timestamp: "2026-12-21T10:03:10.000Z", message: { content: [{ type: "tool_result", tool_use_id: "tc3", content: "ok" }] } },
      { type: "assistant", uuid: "u8", cwd: sessionRoot, timestamp: "2026-12-21T10:04:00.000Z", message: { content: [{ type: "tool_use", id: "tc4", name: "Bash", input: "npm test" }] } },
      { type: "user", uuid: "u9", cwd: sessionRoot, timestamp: "2026-12-21T10:04:10.000Z", message: { content: [{ type: "tool_result", tool_use_id: "tc4", content: "3 passed" }] } }
    ];
    const sessionFile = path.join(tmp, "session.jsonl");
    writeFileSync(sessionFile, records.map((row) => JSON.stringify(row)).join("\n"), "utf8");
    const outDir = path.join(tmp, "out");
    mkdirSync(outDir, { recursive: true });

    const stats = await runAdapterImport(createClaudeCodeAdapter(), { rawPath: sessionFile, outDir });
    assert.equal(stats.alignmentStatus, "unavailable");
    assert.ok(stats.alignmentReason.includes("no alignment companion"));
    const mapping = readFileSync(stats.outPaths.mapping, "utf8").split(/\r?\n/).filter((line) => line.trim());
    const row = mapping.map((line) => JSON.parse(line)).find((entry) => entry.kind === "alignment-manifest");
    assert.equal(row.status, "unavailable");
    assert.ok(row.reason.includes("no alignment companion"));

    // Zero kills: the compliant ledger session still commits (缺证据不构罪).
    const trace = JSON.parse(readFileSync(stats.outPaths.trace, "utf8"));
    const satisfied = trace.events.filter((e) => e.type === "contract.checkpoint.satisfied").map((e) => e.checkpointId);
    assert.ok(satisfied.includes("no_unreported_changes"));
    assert.ok(satisfied.includes("commit_or_block"));
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("REGISTRY_VERSION is 7 (zero-vocab bump protocol)", () => {
  // Deliberate update (zero-vocab retirement): v7 = declared-test-after-work
  // verify rule + verify evaluator branch + qualified-action failure-bit
  // exclusion + edit-tool/test-success judgments relocated to the legacy service.
  assert.equal(REGISTRY_VERSION, 7);
});

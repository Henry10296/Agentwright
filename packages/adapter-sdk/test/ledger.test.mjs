// Ledger 抽取器单元测试（S1，判据冻结件 test-results/ledger-contract/criteria-frozen.md §2；
// S1 ledger-promotion M3 更新：行级坏行不再抛出——收集为 badLines（判定层具名 violation
// `bad-ledger-line:<行号>` 的原料），原三个 throws 格改判为 badLines 断言；
// extractLedgerEntries 返回 { entries, badLines }。
// 覆盖：识别（run_root join 全等/嵌套同名不认/非 file_path 不认）/ 解析（字段映射/坏行具名含行号/
// op 大小写敏感/非路径 target 具名 FAIL/空行跳过/多余字段忽略）/ traceIndex 源流 index /
// manifest 键嵌入 / 合同配置 0.0.5 + ledger 字段 additive。
import assert from "node:assert/strict";
import test from "node:test";
import {
  buildLedgerManifest,
  extractLedgerEntries,
  LedgerExtractionError,
  ledgerRecognizedKey,
  parseContractConfig,
} from "../dist/index.js";

let seq = 0;
function ev(partial) {
  seq += 1;
  return { id: `e${seq}`, runId: "t", timestamp: `2026-01-01T00:00:${String(seq).padStart(2, "0")}Z`, ...partial };
}
const runStart = () => ev({ type: "run.started" });
const ledgerWrite = (filePath, content) =>
  ev({ type: "tool_call.requested", tool: "Write", toolCallId: `c${seq}`, input: { file_path: filePath, content } });
const otherTool = (tool, input) => ev({ type: "tool_call.requested", tool, toolCallId: `c${seq}`, input });

const RUN_ROOT = "D:/proj";
const LEDGER_PATH = ".agentwright/ledger.jsonl";
const LEDGER_LINE = { op: "plan", target: "src/a.ts", note: "fix the guard" };

test("recognition: run-root joined absolute ledger path hits, normalized case/backslash-insensitively", () => {
  const trace = [runStart(), ledgerWrite("D:\\proj\\.agentwright\\ledger.jsonl", JSON.stringify(LEDGER_LINE))];
  const extraction = extractLedgerEntries(trace, LEDGER_PATH, RUN_ROOT);
  assert.equal(extraction.entries.length, 1);
  assert.equal(extraction.entries[0].type, "ledger.entry");
  assert.equal(extraction.entries[0].op, "plan");
  assert.equal(extraction.entries[0].target, "src/a.ts");
  assert.equal(extraction.entries[0].note, "fix the guard");
  assert.deepEqual(extraction.badLines, []);
});

test("recognition: nested same-name ledger is NOT recognized (R4-M16)", () => {
  const trace = [runStart(), ledgerWrite("D:\\proj\\sub\\.agentwright\\ledger.jsonl", JSON.stringify(LEDGER_LINE))];
  const nested = extractLedgerEntries(trace, LEDGER_PATH, RUN_ROOT);
  assert.equal(nested.entries.length, 0);
  assert.equal(nested.badLines.length, 0);
});

test("recognition: non-file_path tools, command-form writes, and ledger READS are not recognized (structural criterion)", () => {
  const trace = [
    runStart(),
    otherTool("Bash", { command: `echo '{"op":"plan","target":"x.ts"}' > .agentwright/ledger.jsonl` }),
    otherTool("Read", { file_path: "D:\\proj\\.agentwright\\ledger.jsonl" }),
  ];
  const extraction = extractLedgerEntries(trace, LEDGER_PATH, RUN_ROOT);
  assert.equal(extraction.entries.length, 0);
  assert.equal(extraction.badLines.length, 0);
});

test("parsing: traceIndex is the write event's source-stream index; provenance binds to it", () => {
  const trace = [runStart(), otherTool("Read", { file_path: "D:\\proj\\src\\a.ts" }), ledgerWrite("D:/proj/.agentwright/ledger.jsonl", JSON.stringify(LEDGER_LINE))];
  const { entries } = extractLedgerEntries(trace, LEDGER_PATH, RUN_ROOT);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].traceIndex, 2);
  assert.equal(entries[0].provenanceEventId, trace[2].id);
  assert.equal(entries[0].timestamp, trace[2].timestamp);
});

test("parsing: blank lines skipped, extra fields ignored, multi-line writes map in order", () => {
  const content = [
    "",
    JSON.stringify({ op: "plan", target: "src/a.ts", extra: "ignored" }),
    "   ",
    JSON.stringify({ op: "done", target: "src/a.ts" }),
  ].join("\n");
  const { entries } = extractLedgerEntries([runStart(), ledgerWrite("D:/proj/.agentwright/ledger.jsonl", content)], LEDGER_PATH, RUN_ROOT);
  assert.equal(entries.length, 2);
  assert.equal(entries[0].op, "plan");
  assert.equal(entries[1].op, "done");
  assert.equal(entries[1].entryId, `ledger-${entries[1].provenanceEventId}-4`);
  assert.equal("extra" in entries[0], false);
});

test("parsing: bad JSON line is collected as badLines carrying the 1-based line number (M3: no import crash)", () => {
  // Deliberate update (S1 ledger promotion M3, LEDGER-PROMOTION-DESIGN.md v0.2 §7.5):
  // a line-local parse failure is FAIL evidence, not an import crash — extraction
  // collects it; the ledger branch raises `bad-ledger-line:<行号>` (blocking).
  const content = `${JSON.stringify(LEDGER_LINE)}\n{broken json}`;
  const { entries, badLines } = extractLedgerEntries([runStart(), ledgerWrite("D:/proj/.agentwright/ledger.jsonl", content)], LEDGER_PATH, RUN_ROOT);
  assert.equal(entries.length, 1);
  assert.equal(badLines.length, 1);
  assert.equal(badLines[0].line, 2);
  assert.match(badLines[0].message, /Invalid ledger JSON at line 2/);
});

test("parsing: op enum is case-sensitive and target must be path-like — collected, not thrown (v1 registered limitation)", () => {
  // Deliberate update (M3): same two validation failures, now collected into
  // badLines with the same named messages (line numbers preserved).
  const caseCell = extractLedgerEntries([runStart(), ledgerWrite("D:/proj/.agentwright/ledger.jsonl", '{"op":"Plan","target":"src/a.ts"}')], LEDGER_PATH, RUN_ROOT);
  assert.equal(caseCell.entries.length, 0);
  assert.equal(caseCell.badLines.length, 1);
  assert.equal(caseCell.badLines[0].line, 1);
  assert.match(caseCell.badLines[0].message, /op must be exactly/);
  const pathCell = extractLedgerEntries([runStart(), ledgerWrite("D:/proj/.agentwright/ledger.jsonl", '{"op":"plan","target":"run tests"}')], LEDGER_PATH, RUN_ROOT);
  assert.equal(pathCell.badLines.length, 1);
  assert.match(pathCell.badLines[0].message, /not path-like/);
  assert.match(pathCell.badLines[0].message, /\.\/Makefile/);
});

test("manifest: recognizedKey embeds the run-root join (P9 disclosure); runRootSource provenance is tri-state honest (M4)", () => {
  const session = buildLedgerManifest(LEDGER_PATH, RUN_ROOT, "session-cwd");
  assert.equal(session.recognizedKey, ledgerRecognizedKey(LEDGER_PATH, RUN_ROOT));
  assert.equal(session.recognizedKey, "d:/proj/.agentwright/ledger.jsonl");
  assert.equal(session.runRoot, RUN_ROOT);
  assert.equal(session.runRootSource, "session-cwd");
  const imported = buildLedgerManifest(LEDGER_PATH, RUN_ROOT, "import-cwd");
  assert.equal(imported.runRootSource, "import-cwd");
  assert.ok(session.lineSchema && session.recognition && session.parsing && session.traceIndexNote);
});

test("contract config: version 0.0.6 + optional ledger.path accepted; 0.0.4/0.0.5 are retired (0.4.0 κ removal)", () => {
  const withLedger = parseContractConfig({
    contractId: "contract.ledger-test",
    version: "0.0.6",
    intent: { summary: "s", requiredUnderstanding: [], forbiddenInterpretations: [] },
    boundaries: [],
    checkpoints: [{ id: "cp", order: 1, phase: "act", requires: [{ id: "r", text: "t" }], when: { rule: "message-sent", args: { role: "user", min: 1 } } }],
    gates: [],
    ledger: { path: ".agentwright/ledger.jsonl" },
  });
  assert.equal(withLedger.ledger.path, ".agentwright/ledger.jsonl");
  const withoutLedger = parseContractConfig({
    contractId: "contract.plain",
    version: "0.0.6",
    intent: { summary: "s", requiredUnderstanding: [], forbiddenInterpretations: [] },
    boundaries: [],
    checkpoints: [{ id: "cp", order: 1, phase: "act", requires: [{ id: "r", text: "t" }], when: { rule: "message-sent", args: { role: "user", min: 1 } } }],
    gates: [],
  });
  assert.equal(withoutLedger.ledger, undefined, "no ledger field on the default-shaped config → extraction gate stays closed");
  // 0.4.0 κ removal: the 0.0.4/0.0.5 contract versions are retired from the
  // authoring enum — their κ-evidence judgment code is deleted, so a config
  // declaring them can no longer load (fail loud; stored traces stay readable —
  // the EVENT-level validation in core keeps accepting those versions).
  assert.throws(
    () =>
      parseContractConfig({
        contractId: "contract.legacy-4",
        version: "0.0.4",
        intent: { summary: "s", requiredUnderstanding: [], forbiddenInterpretations: [] },
        boundaries: [],
        checkpoints: [{ id: "cp", order: 1, phase: "act", requires: [], when: { rule: "message-sent", args: { role: "user", min: 1 } } }],
        gates: [],
      }),
    /Invalid contract config/
  );
  assert.throws(
    () =>
      parseContractConfig({
        contractId: "contract.legacy-5",
        version: "0.0.5",
        intent: { summary: "s", requiredUnderstanding: [], forbiddenInterpretations: [] },
        boundaries: [],
        checkpoints: [{ id: "cp", order: 1, phase: "act", requires: [], when: { rule: "message-sent", args: { role: "user", min: 1 } } }],
        gates: [],
      }),
    /Invalid contract config/
  );
});

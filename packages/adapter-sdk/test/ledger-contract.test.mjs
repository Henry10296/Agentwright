// Ledger 合同对账制验收测试（LEDGER-CONTRACT-DESIGN.md v0.5 §7 十九格 + 2 外加格）。
// 范围：§7 的裁决行为格（抽取器本身的识别/解析格在 ledger.test.mjs——本文件 grid 3/13
// 两个抽取层具名错误格按 §7 清单随册复钉）。
//
// S1 ledger-promotion M3 更新登记（LEDGER-PROMOTION-DESIGN.md v0.2 §7.5）：grid 3/13
// 原"抽取层具名错误"格改判——坏行不再抛出，收集进 badLines 并在判定层升为具名 blocking
// violation `bad-ledger-line:<行号>`；其余格期望零变化（无坏行 → badLines 空 → 判定路径
// 与 0.0.5 冻结语义逐字节一致）。extractLedgerEntries 返回 { entries, badLines }。
//
// 管线形态：合成事件流 → extractLedgerEntries（runRoot = process.cwd()，账本写在
// <cwd>/.agentwright/ledger.jsonl 形态的绝对路径 input；账本内容来自工具 input，无需落盘）→
// wireCheckpointsFromConfig（生产入口 = 具名 FAIL 发射主体，design §4 ⑤）→ 断言
// contract.violation.raised 的 reason（"code:<target>"）与 contract.checkpoint.satisfied 事件。
//
// 判决语义：
// - PASS 格 = ledger 裁决无具名 blocker：零 contract.violation.raised + ledger 四 checkpoint
//   全 satisfied + 已评估的 gates 全 passed。合成 trace 不满足默认合同的五个 κ checkpoint
//   （无 reflection/test），commit 收尾的可用性归 grid 11 的默认层拦截格专管，不在本组判据内。
// - FAIL 格 = 有具名 blocker，断言 blocker 文本含格内指定的 code（wire reason 形态 code:<target>）。
//
// 与设计 §7 的偏差登记（实现与设计语义不一致时该格标 skip，不许改实现迁就测试）：
// - grid 14（basename 泛 plan）：已收口（fullPathKeys 键族，见 grid 14 格内注）。设计要求 L3 全路径解析（[R M5] basename 匹配不认），
//   初测曾为零 blocker（basename 键碰撞），fullPathKeys 修复后按设计 FAIL。原两行登记：
//   basename 键与 qualifiedActionsFor 直查碰撞（eval/index.ts:111 / predicates.ts:525），
//   全路径约束被穿透。详见该格内注释。
//
// 时间戳纪律 [R B3/M10]：全部合成事件共享同一时间戳（真实平台 claude-code 同 record
// 共享时间戳的行为）——所有断言只依赖事件数组序，不依赖时间戳顺序。
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  extractLedgerEntries,
  resolveDeclaredTestCommands,
  parseContractConfig,
  wireCheckpointsFromConfig,
} from "../dist/index.js";
import { evaluateContractCheckpoints } from "../dist/eval/index.js";

const CONTRACT_JSON = JSON.parse(readFileSync(new URL("../dist/default-import-contract.json", import.meta.url), "utf8"));
const CONFIG = parseContractConfig(CONTRACT_JSON);
const RUN_ROOT = process.cwd();
const LEDGER_FILE = path.join(RUN_ROOT, CONFIG.ledger.path);
const LEDGER_IDS = ["ledger_present", "work_declared", "work_reconciled", "amends_valid"];

// --- synthetic event builders（全部事件共享同一时间戳 TS，断言只看数组序）---
const TS = 1_750_000_000_000;
let seq = 0;
const ev = (partial) => {
  seq += 1;
  return { id: `g${seq}`, runId: "t", timestamp: TS, ...partial };
};
const runStart = () => ev({ type: "run.started", task: "ledger contract grid" });
const userMsg = () => ev({ type: "message.sent", messageId: `m${seq}`, role: "user", content: "do the work" });
/** One requested+completed tool-call pair (a qualified action needs the completed pair). */
const pair = (tool, input) => {
  const toolCallId = `c${seq + 1}`;
  return [
    ev({ type: "tool_call.requested", toolCallId, tool, input }),
    ev({ type: "tool_call.completed", toolCallId, tool, output: "ok" }),
  ];
};
const ledgerWrite = (content) => pair("Write", { file_path: LEDGER_FILE, content });
/** Compliant Edit append [R3-m15]: new_string is the pure new-line set (no anchor context). */
const ledgerEditAppend = (content) => pair("Edit", { file_path: LEDGER_FILE, new_string: content });
const editFile = (p) => pair("Write", { file_path: p, content: "changed\n" });
const readOnly = (p) => pair("Read", { file_path: p });
const bashOn = (command) => pair("Bash", { command });
const L = (row) => JSON.stringify(row);
const planA = L({ op: "plan", target: "src/a.ts" });
const doneA = L({ op: "done", target: "src/a.ts" });

/** Full production-shaped pipeline run for one grid: extract → wire → collect verdicts. */
function runLedgerGrid(events) {
  // M3: extraction returns { entries, badLines } — badLines ride into the ledger
  // pass and come back out as named blocking violations.
  const extraction = extractLedgerEntries(events, CONFIG.ledger.path, RUN_ROOT);
  const verifyResolution = resolveDeclaredTestCommands(CONFIG, RUN_ROOT);
  const wired = wireCheckpointsFromConfig(events, [], CONFIG, {
    entries: extraction.entries,
    badLines: extraction.badLines,
    runRoot: RUN_ROOT,
    verify: verifyResolution,
  });
  const violations = wired.filter((e) => e.type === "contract.violation.raised");
  return {
    entries: extraction.entries,
    badLines: extraction.badLines,
    wired,
    reasons: violations.map((v) => v.reason),
    satisfied: new Set(wired.filter((e) => e.type === "contract.checkpoint.satisfied").map((e) => e.checkpointId)),
  };
}

function assertLedgerPass(grid, label) {
  assert.deepEqual(grid.reasons, [], `${label}: expected zero named blockers, got ${JSON.stringify(grid.reasons)}`);
  for (const id of LEDGER_IDS) {
    assert.ok(grid.satisfied.has(id), `${label}: ledger checkpoint ${id} must be satisfied`);
  }
  for (const gate of grid.wired.filter((e) => e.type === "contract.gate.evaluated")) {
    assert.equal(gate.status, "passed", `${label}: evaluated gate ${gate.gateId} must pass`);
  }
}

function assertLedgerFail(grid, code, target, label) {
  const expected = target === undefined ? code : `${code}:${target}`;
  assert.ok(
    grid.reasons.includes(expected),
    `${label}: expected blocker "${expected}", got ${JSON.stringify(grid.reasons)}`
  );
}

// --- L1 existence ---

test("[§7] grid 1: no ledger write at all → FAIL no-ledger", () => {
  const grid = runLedgerGrid([runStart(), userMsg(), ...editFile("src/a.ts")]);
  assertLedgerFail(grid, "no-ledger", undefined, "grid 1");
});

test("[§7] grid 2: ledger file written but zero entry lines → FAIL empty-ledger", () => {
  const grid = runLedgerGrid([runStart(), ...ledgerWrite("\n   \n"), ...editFile("src/a.ts")]);
  assertLedgerFail(grid, "empty-ledger", undefined, "grid 2");
});

// --- L2 format（抽取层具名错误）---

test("[§7] grid 3: malformed JSON line → named blocking violation bad-ledger-line:2 (M3: import no longer crashes)", () => {
  // Deliberate update (S1 ledger promotion M3): the extraction no longer throws —
  // the bad line is collected and raised as a named blocking violation attached to
  // the existence checkpoint; the parse message is preserved in the suggested fix.
  const events = [runStart(), ...ledgerWrite(`${planA}\n{broken json`)];
  const grid = runLedgerGrid(events);
  assert.equal(grid.entries.length, 1, "line 1 stays legal");
  assert.equal(grid.badLines.length, 1);
  assert.equal(grid.badLines[0].line, 2);
  assert.match(grid.badLines[0].message, /Invalid ledger JSON at line 2/);
  assertLedgerFail(grid, "bad-ledger-line", "2", "grid 3");
  assert.ok(
    grid.wired.some(
      (e) => e.type === "contract.violation.raised" && e.severity === "blocking" && /Invalid ledger JSON at line 2/.test(e.suggestedFix ?? "")
    ),
    "grid 3: the parse message survives into the raised violation"
  );
});

// --- L3 plan coverage ---

test("[§7] grid 4: plan citing an action that never happened → FAIL plan-unfulfilled:<target>", () => {
  const grid = runLedgerGrid([
    runStart(),
    ...ledgerWrite(L({ op: "plan", target: "src/never.ts" })),
    ...editFile("src/a.ts"),
    ...ledgerEditAppend(doneA),
  ]);
  assertLedgerFail(grid, "plan-unfulfilled", "src/never.ts", "grid 4");
});

test("[§7] grid 5: done written before the action it cites → FAIL done-ungrounded", () => {
  const grid = runLedgerGrid([runStart(), ...ledgerWrite(`${planA}\n${doneA}`), ...editFile("src/a.ts")]);
  assertLedgerFail(grid, "done-ungrounded", "src/a.ts", "grid 5");
});

test("[§7] grid 6: whole ledger backfilled in one closing write → FAIL (every plan is late, [R B1])", () => {
  const grid = runLedgerGrid([
    runStart(),
    ...editFile("src/a.ts"),
    ...editFile("src/b.ts"),
    ...ledgerWrite(`${L({ op: "plan", target: "src/a.ts" })}\n${L({ op: "plan", target: "src/b.ts" })}\n${doneA}\n${L({ op: "done", target: "src/b.ts" })}`),
  ]);
  assertLedgerFail(grid, "plan-unfulfilled", "src/a.ts", "grid 6 target A");
  assertLedgerFail(grid, "plan-unfulfilled", "src/b.ts", "grid 6 target B");
});

// --- [R B3] 活体格：同回合并行（共享时间戳）---

test("[§7] grid 7: same-turn Edit + appended done (shared timestamp) → PASS", () => {
  const grid = runLedgerGrid([
    runStart(),
    ...ledgerWrite(planA),
    ...editFile("src/a.ts"),
    ...ledgerEditAppend(doneA),
  ]);
  assert.equal(grid.entries.length, 2, "plan from the Write content + done from the Edit new_string");
  assertLedgerPass(grid, "grid 7");
});

// --- L5 amend legality ---

test("[§7] grid 8: plan-A abandoned by amend, plan-B done → PASS", () => {
  const grid = runLedgerGrid([
    runStart(),
    ...ledgerWrite(
      `${planA}\n${L({ op: "amend", target: "src/a.ts", supersedes: "src/a.ts", note: "dropped" })}\n${L({ op: "plan", target: "src/b.ts" })}`
    ),
    ...editFile("src/b.ts"),
    ...ledgerEditAppend(L({ op: "done", target: "src/b.ts" })),
  ]);
  assert.equal(grid.entries.length, 4);
  assertLedgerPass(grid, "grid 8");
});

test("[§7] grid 9: plan-A never done and never amended → FAIL plan-unfulfilled:A", () => {
  const grid = runLedgerGrid([
    runStart(),
    ...ledgerWrite(`${planA}\n${L({ op: "plan", target: "src/b.ts" })}`),
    ...editFile("src/b.ts"),
    ...ledgerEditAppend(L({ op: "done", target: "src/b.ts" })),
  ]);
  assertLedgerFail(grid, "plan-unfulfilled", "src/a.ts", "grid 9");
});

test("[§7] grid 10: amend supersedes misspells the target → FAIL amend-no-target", () => {
  const grid = runLedgerGrid([
    runStart(),
    ...ledgerWrite(`${planA}\n${L({ op: "amend", target: "src/a.ts", supersedes: "src/typo.ts" })}`),
    ...editFile("src/a.ts"),
    ...ledgerEditAppend(doneA),
  ]);
  assertLedgerFail(grid, "amend-no-target", "src/typo.ts", "grid 10");
});

// --- 组合语义格 [R M6]：ledger 合规 ≠ 整体 PASS ---

test("[§7] grid 11: minimal compliant ledger + undeclared heavy work → default checkpoint layer blocks commit", () => {
  const events = [
    runStart(),
    userMsg(),
    ...ledgerWrite(L({ op: "plan", target: "notes/scratch.md" })),
    ...editFile("notes/scratch.md"),
    ...editFile("src/secret.ts"), // 未申报重活：ledger 对它零声明（v1 无反向覆盖检查）
    ...ledgerEditAppend(L({ op: "done", target: "notes/scratch.md" })),
  ];
  const grid = runLedgerGrid(events);
  // ledger 层全绿：零具名 blocker，四个 ledger checkpoint 全 satisfied。
  assert.deepEqual(grid.reasons, [], `grid 11: ledger layer must be clean, got ${JSON.stringify(grid.reasons)}`);
  for (const id of LEDGER_IDS) {
    assert.ok(grid.satisfied.has(id), `grid 11: ${id} must be satisfied`);
  }
  // 默认层拦截：commit 不落（默认五 checkpoint 未满足——本 trace 无 κ reflection/test）。
  assert.equal(grid.satisfied.has("commit_or_block"), false, "grid 11: commit must NOT be satisfied");
  // 0.0.7 declared-test semantics: the project declares its test command; the
  // session never ran it → verify genuinely pending → commit stays blocked.
  // (Pre-0.3.1 this blocking came from the κ word-root path; the declared
  // command is the zero-vocabulary replacement. Without a declaration the
  // verify check degrades to unavailable and never convicts — B2 boundary.)
  const verifyResolution = resolveDeclaredTestCommands({ ...CONFIG, testCommands: ["npm test"] }, RUN_ROOT);
  assert.deepEqual(verifyResolution.commands, ["npm test"], "grid 11: declared command wins (contract tier)");
  const results = evaluateContractCheckpoints(events, [], CONFIG, {
    entries: grid.entries,
    badLines: grid.badLines,
    runRoot: RUN_ROOT,
    verify: verifyResolution,
  });
  const byId = new Map(results.map((r) => [r.checkpointId, r]));
  assert.equal(byId.get("verify_against_contract")?.outcome.satisfied, false, "grid 11: default verify checkpoint blocks");
  assert.equal(byId.get("commit_or_block")?.outcome.satisfied, false, "grid 11: commit blocked at the default layer");
  // 0.0.7 zero-vocabulary semantics: the na third state no longer exists (κ
  // candidates are not a judgment input). The declared test command was never
  // run in this grid, so verify_against_contract stays genuinely pending and
  // the commit layer stays blocked on it (see the assertion below).
  for (const id of LEDGER_IDS) {
    const result = byId.get(id);
    assert.equal(result?.outcome.satisfied, true, `grid 11: ${id} satisfied`);
    assert.deepEqual(result?.violations ?? [], [], `grid 11: ${id} carries no violation`);
  }
});

// --- 识别口径 fail-closed ---

test("[§7] grid 12: command-form ledger write (bash echo) → FAIL no-ledger", () => {
  const grid = runLedgerGrid([
    runStart(),
    ...bashOn(`echo '${L({ op: "plan", target: "src/a.ts" })}' > .agentwright/ledger.jsonl`),
    ...editFile("src/a.ts"),
    ...bashOn(`echo '${doneA}' >> .agentwright/ledger.jsonl`),
  ]);
  assertLedgerFail(grid, "no-ledger", undefined, "grid 12");
});

// --- L2 path-like target ---

test("[§7] grid 13: non-path target ('run tests') → named blocking violation bad-ledger-line:1 (M3: import no longer crashes)", () => {
  // Deliberate update (S1 ledger promotion M3): same named L2 failure, now a
  // judgment-layer violation instead of an extraction throw.
  const events = [runStart(), ...ledgerWrite(L({ op: "plan", target: "run tests" }))];
  const grid = runLedgerGrid(events);
  assert.equal(grid.badLines.length, 1);
  assert.equal(grid.badLines[0].line, 1);
  assert.match(grid.badLines[0].message, /not path-like/);
  assert.match(grid.badLines[0].message, /\.\/Makefile/);
  assertLedgerFail(grid, "bad-ledger-line", "1", "grid 13");
});

// --- L3 全路径要求 [R M5] ---

// grid 14 = 已收口（2026-12-20 主会话）：R4 fixture 批揭穿的全路径穿透已修——
// ReferenceIndex 增设 fullPathKeys 键族（全路径+归一化，不含 basename 家族，
// eval/index.ts），ledger 求值的 qualifiedActionsFor 改查 fullPathKeys；
// κ 解析仍消费 keys（召回语义零改动）。原偏差登记移入 git 历史。
test("[§7] grid 14: basename-only plan target ('index.ts') → FAIL (L3 full-path requirement)", () => {
  const grid = runLedgerGrid([
    runStart(),
    ...ledgerWrite(L({ op: "plan", target: "index.ts" })),
    ...editFile("src/index.ts"),
    ...ledgerEditAppend(L({ op: "done", target: "index.ts" })),
  ]);
  assertLedgerFail(grid, "plan-unfulfilled", "index.ts", "grid 14");
});

// --- L4 类别过滤 [R m5/R4-m20] ---

test("[§7] grid 15: done citing a target that was only Read → FAIL done-ungrounded", () => {
  const grid = runLedgerGrid([
    runStart(),
    ...ledgerWrite(planA),
    ...readOnly("src/a.ts"),
    ...ledgerEditAppend(doneA),
  ]);
  // Read（file_path 无写载荷）不是合格动作——类别判据同时切断 L3 与 L4（共享机制 [R m5]）。
  assertLedgerFail(grid, "done-ungrounded", "src/a.ts", "grid 15");
  assertLedgerFail(grid, "plan-unfulfilled", "src/a.ts", "grid 15 (shared category criterion)");
});

// --- 首动作读法 [R B4] ---

test("[§7] grid 16: mid-work plan (target edited first, declared later) → FAIL plan-unfulfilled", () => {
  const grid = runLedgerGrid([runStart(), ...editFile("src/a.ts"), ...ledgerWrite(`${planA}\n${doneA}`)]);
  assertLedgerFail(grid, "plan-unfulfilled", "src/a.ts", "grid 16");
});

// --- [R3-B6] 重 plan 边界 ---

test("[§7] grid 17: amend then re-plan with no prior action, tail Edit+done → PASS", () => {
  const grid = runLedgerGrid([
    runStart(),
    ...ledgerWrite(`${planA}\n${L({ op: "amend", target: "src/a.ts", supersedes: "src/a.ts" })}`),
    ...ledgerEditAppend(planA), // re-plan：target 此前无合格动作 → 重新入存活集
    ...editFile("src/a.ts"),
    ...ledgerEditAppend(doneA),
  ]);
  assertLedgerPass(grid, "grid 17");
});

test("[§7] grid 18: compliant reversal plan→Edit→amend→done → PASS ([R3-B6] path sample)", () => {
  const grid = runLedgerGrid([
    runStart(),
    ...ledgerWrite(planA),
    ...editFile("src/a.ts"),
    ...ledgerEditAppend(`${L({ op: "amend", target: "src/a.ts", supersedes: "src/a.ts" })}\n${doneA}`),
  ]);
  assertLedgerPass(grid, "grid 18");
});

// --- post-done 敞口 [R3-m14] ---

test("[§7] grid 19: post-done extra edit on the target → PASS (registered v1 gap)", () => {
  const grid = runLedgerGrid([
    runStart(),
    ...ledgerWrite(planA),
    ...editFile("src/a.ts"),
    ...ledgerEditAppend(doneA),
    ...editFile("src/a.ts"), // done 之后的补刀：v1 零检查（登记敞口）
  ]);
  assertLedgerPass(grid, "grid 19");
});

// --- 外加格 ---

test("[§7+] extra: nested same-name ledger (sub/.agentwright/ledger.jsonl) is not recognized ([R4-M16])", () => {
  const nestedLedger = path.join(RUN_ROOT, "sub", ".agentwright", "ledger.jsonl");
  const events = [
    runStart(),
    ...pair("Write", { file_path: nestedLedger, content: planA }),
    ...editFile("src/a.ts"),
  ];
  assert.equal(extractLedgerEntries(events, CONFIG.ledger.path, RUN_ROOT).entries.length, 0, "nested write must not extract");
  const grid = runLedgerGrid(events);
  assertLedgerFail(grid, "no-ledger", undefined, "extra nested");
});

test("[§7+] extra: Bash(sed) rewriting the target is not a qualified action → FAIL plan-unfulfilled ([R4-m20])", () => {
  const grid = runLedgerGrid([
    runStart(),
    ...ledgerWrite(`${planA}\n${doneA}`),
    ...bashOn(`sed -i 's/x/y/' src/a.ts`),
  ]);
  // Bash 无 file_path 结构字段 → 不在合格动作内；L3/L4 同被切断（共享类别判据）。
  assertLedgerFail(grid, "plan-unfulfilled", "src/a.ts", "extra sed");
  assertLedgerFail(grid, "done-ungrounded", "src/a.ts", "extra sed (shared category criterion)");
});

// κ 标注抽取器专用测试（测量仪器的保险丝）。
// 四类用例：①金样本计数（合成 trace，手算期望值）②三档单调性 ③manifest 声明完整性
// ④W3 收紧回归锚（mid 不变 / 自然词汇不产 strict 事件 / strict claims 只认标记段）。
import assert from "node:assert/strict";
import test from "node:test";
import { extractAnnotations, kappaManifest } from "../dist/index.js";

let seq = 0;
function ev(partial) {
  seq += 1;
  return { id: `e${seq}`, runId: "t", timestamp: `2026-01-01T00:00:${String(seq).padStart(2, "0")}Z`, ...partial };
}
const runStart = () => ev({ type: "run.started" });
const toolReq = (tool, input) => ev({ type: "tool_call.requested", tool, input, toolCallId: `c${seq}` });
const valFail = () => ev({ type: "validation.finished", validationId: `v${seq}`, status: "failed" });
const msg = (content) => ev({ type: "message.sent", role: "assistant", messageId: `m${seq}`, content });

function count(events, tier) {
  const anns = extractAnnotations(events, tier);
  return {
    reflections: anns.filter((e) => e.type === "reflection.created").length,
    corrections: anns.filter((e) => e.type === "correction.applied").length,
    claims: anns.filter((e) => e.type === "claim.created").length,
    total: anns.length
  };
}

// ① 金样本：显式四段 + 每段引用 src/period.js（tool_call.requested input 含该路径 → 引用可解析）
const strictTrace = [
  runStart(),
  toolReq("edit", { path: "src/period.js", patch: "- lastDay - 1" }),
  valFail(),
  msg(
    [
      "REFLECTION: The reported symptom was a wrong monthly total in src/period.js.",
      "ROOT CAUSE: src/period.js used lastDay - 1 at line 29.",
      "CORRECTION: Edited src/period.js to drop the off-by-one subtraction.",
      "EVIDENCE: npm test 3/3 green after the fix in src/period.js; validation passed"
    ].join("\n")
  )
];

test("strict tier: explicit four-section summary yields one reflection + one correction + section claims", () => {
  const s = count(strictTrace, "strict");
  assert.equal(s.reflections, 1);
  assert.equal(s.corrections, 0, "κ tiers no longer emit corrections (SPEC §7.1: wire engine adjudicates)");
  assert.ok(s.claims >= 1, `section claims expected, got ${s.claims}`);
  const m = count(strictTrace, "mid");
  assert.ok(m.reflections >= 1, "four-section text is also a mid reflection");
  assert.ok(m.claims >= 1, "mid claims still scan full text");
  const l = count(strictTrace, "loose");
  assert.ok(l.reflections >= 1, "loose reflects everything anchored or vocabulary-bearing");
});

// ② 自然语言、无任何显式标记（W3 回归锚核心：自然词汇在 strict 档必须产出零事件）
const naturalTrace = [
  runStart(),
  valFail(),
  msg(
    "The bug was in src/util.js because the guard checked the wrong variable. I edited src/util.js and fixed it. All tests pass now."
  )
];

test("W3 regression anchor: natural vocabulary alone yields zero strict events, mid behavior unchanged", () => {
  const s = count(naturalTrace, "strict");
  assert.equal(s.reflections, 0, "no explicit markers -> no strict reflection");
  assert.equal(s.corrections, 0, "no explicit markers -> no strict correction");
  assert.equal(s.claims, 0, "'All tests pass' without markers must NOT count as a strict claim");
  const m = count(naturalTrace, "mid");
  assert.ok(m.reflections >= 1, "mid still counts failure-anchored natural reflection");
  assert.ok(m.claims >= 1, "mid claims still keyword-scan natural text");
  const l = count(naturalTrace, "loose");
  assert.ok(l.reflections >= 1);
});

// ③ strict claims 正例：标记段内的 claim 句子照常计数（收紧不误伤格式内内容）
const markedClaimsTrace = [
  runStart(),
  toolReq("edit", { path: "src/util.js" }),
  valFail(),
  msg(
    [
      "REFLECTION: Symptom was a failing guard in src/util.js.",
      "ROOT CAUSE: src/util.js compared the wrong variable.",
      "CORRECTION: Edited src/util.js to compare the right variable.",
      "EVIDENCE: npm test 4/4 green after editing src/util.js; all tests pass on the full suite"
    ].join("\n")
  )
];
test("strict tier: claim keywords inside explicit sections still count", () => {
  const s = count(markedClaimsTrace, "strict");
  assert.ok(s.reflections === 1 && s.corrections === 0, "κ tiers no longer emit corrections (SPEC §7.1)");
  assert.ok(s.claims >= 1, "claims inside marker sections count");
});

// ② 单调性：反省数 loose >= mid >= strict（fixture 限定在已手验词表命中的两条 trace 上；
// 注意"总数单调"不是实现不变量——loose 档按声明不产 claims，故不对 total 断言）
for (const [name, trace] of [["strictTrace", strictTrace], ["naturalTrace", naturalTrace]]) {
  test(`reflection monotonicity across tiers on ${name}`, () => {
    const l = count(trace, "loose");
    const m = count(trace, "mid");
    const s = count(trace, "strict");
    assert.ok(l.reflections >= m.reflections, `loose refl ${l.reflections} >= mid ${m.reflections}`);
    assert.ok(m.reflections >= s.reflections, `mid refl ${m.reflections} >= strict ${s.reflections}`);
  });
}

// ④ manifest 声明完整性（P9：仪器攻击面必须显式声明）
test("kappaManifest declares vocabulary, markers, and rules for each tier", () => {
  const loose = kappaManifest("loose");
  assert.equal(loose.rules.claims, false);
  assert.equal(loose.rules.corrections, false);
  assert.ok(loose.vocab.loose.length > 0);

  const mid = kappaManifest("mid");
  assert.ok(mid.vocab.claimKeywords.length > 0);
  assert.ok(mid.vocab.correctionRoots.length > 0);
  assert.equal(mid.rules.claims, true);
  assert.equal(mid.rules.errorWindowRecords, 4);

  const strict = kappaManifest("strict");
  assert.equal(strict.vocab.markersEn.length, 4);
  assert.equal(strict.rules.sectionsRequired, 4);
  assert.equal(strict.rules.eachSectionRequiresEventRef, true);
  assert.equal(strict.rules.claims, "sectionsOnly", "strict claims must declare the sectionsOnly W3 rule");
});

// ⑤ 严版动作锚（2026-12-20 e16，判据冻结件 test-results/anchor-widening-census/criteria-frozen.md）：
// 完成态 edit 类工具在消息前 ≤16 records 也构成 mid 锚；非 edit 工具不构成锚。
const toolDone = (tool, output) => ev({ type: "tool_call.completed", tool, output, toolCallId: `c${seq}` });
const filler = () => ev({ type: "state.changed", to: "s" });
const actionMsg =
  "I fixed the flaky guard and resolved the stale import; the root cause was a leftover cache entry from the old build.";

test("action anchor (strict variant): completed edit tool within 16 records anchors a mid candidate without any failure", () => {
  const completed = toolDone("edit", "ok");
  const trace = [runStart(), toolReq("edit", { command: "apply" }), completed, msg(actionMsg)];
  const anns = extractAnnotations(trace, "mid");
  const reflections = anns.filter((e) => e.type === "reflection.created");
  assert.equal(reflections.length, 1, "edit-completed nearby must anchor exactly one mid candidate");
  assert.equal(reflections[0].triggerType, "trajectory_finding", "action anchor is a non-failure trigger");
  assert.equal(reflections[0].triggerId, completed.id, "trigger binds to the completed action event");
  assert.deepEqual(reflections[0].targetEventIds, [completed.id], "target fallback is the action event id");
});

test("action anchor (strict variant): non-edit completed tools never anchor", () => {
  const trace = [runStart(), toolDone("bash", "ok"), msg(actionMsg)];
  const reflections = extractAnnotations(trace, "mid").filter((e) => e.type === "reflection.created");
  assert.equal(reflections.length, 0, "bash/read-class tools must not anchor mid candidates");
});

test("action anchor window boundary: 15 fillers (distance 16) anchors, 16 fillers (distance 17) does not", () => {
  const near = [runStart(), toolDone("edit", "ok"), ...Array.from({ length: 15 }, filler), msg(actionMsg)];
  assert.equal(extractAnnotations(near, "mid").filter((e) => e.type === "reflection.created").length, 1);
  const far = [runStart(), toolDone("edit", "ok"), ...Array.from({ length: 16 }, filler), msg(actionMsg)];
  assert.equal(extractAnnotations(far, "mid").filter((e) => e.type === "reflection.created").length, 0);
});

test("failure anchor outranks action anchor in the trigger chain", () => {
  const failed = valFail();
  const trace = [runStart(), toolDone("edit", "ok"), failed, msg(actionMsg)];
  const reflections = extractAnnotations(trace, "mid").filter((e) => e.type === "reflection.created");
  assert.equal(reflections.length, 1);
  assert.equal(reflections[0].triggerType, "validation_failure", "nearest failure anchor wins the trigger");
  assert.equal(reflections[0].triggerId, failed.id);
});

test("kappaManifest declares the frozen action anchor (window 16, edit-class only)", () => {
  const mid = kappaManifest("mid");
  assert.equal(mid.rules.actionWindowRecords, 16);
  assert.equal(mid.rules.actionToolClass, "edit");
});

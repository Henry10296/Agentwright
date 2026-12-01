// Import guard tests (SPEC §3 fail-loud + soft degradation signal): a session with
// zero canonical events must throw ("no canonical events"), and a session whose raw
// layer holds >= 80% of parsed lines must surface degradationWarning (stats +
// mapping.jsonl) instead of importing silently lossy.
import assert from "node:assert/strict";
import { test, after } from "node:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { importClaudeCodeSession, importCodexSession } from "../dist/index.js";

const tmpRoot = mkdtempSync(path.join(os.tmpdir(), "aw-import-guards-"));
after(function () {
  rmSync(tmpRoot, { recursive: true, force: true });
});

let seq = 0;

function ccUserLine(text) {
  seq += 1;
  return JSON.stringify({
    type: "user",
    uuid: "u" + seq,
    timestamp: "2026-01-01T00:00:00.000Z",
    message: { role: "user", content: text }
  });
}

function ccHarnessLine() {
  seq += 1;
  return JSON.stringify({
    type: "file-history-snapshot",
    uuid: "h" + seq,
    timestamp: "2026-01-01T00:00:01.000Z"
  });
}

function cxUserLine(ordinal, text) {
  return JSON.stringify({
    timestamp: "2026-01-01T00:00:00.000Z",
    ordinal,
    type: "response_item",
    payload: { type: "message", role: "user", content: [{ type: "input_text", text }] }
  });
}

function cxHarnessLine(ordinal) {
  return JSON.stringify({
    timestamp: "2026-01-01T00:00:01.000Z",
    ordinal,
    type: "event_msg",
    payload: { type: "token_count" }
  });
}

function writeSession(name, lines) {
  const filePath = path.join(tmpRoot, name);
  writeFileSync(filePath, lines.join("\n") + "\n", "utf8");
  return filePath;
}

function readMapping(stats) {
  return readFileSync(stats.outPaths.mapping, "utf8");
}

test("claude-code: normal session imports with canonical events and no degradation warning", async function () {
  const rawPath = writeSession("cc-normal.jsonl", [
    ccUserLine("hello"),
    ccUserLine("please fix the bug")
  ]);
  const stats = await importClaudeCodeSession({ rawPath, outDir: path.join(tmpRoot, "out-cc-normal") });
  assert.ok(stats.canonicalEvents >= 1, "expected at least one canonical event");
  assert.equal(stats.degradationWarning, undefined);
  assert.ok(!readMapping(stats).includes("degradation-warning"));
});

test("claude-code: all-harness session fails loud with no canonical events", async function () {
  const rawPath = writeSession(
    "cc-all-harness.jsonl",
    Array.from({ length: 3 }, ccHarnessLine)
  );
  await assert.rejects(
    importClaudeCodeSession({ rawPath, outDir: path.join(tmpRoot, "out-cc-harness") }),
    function (error) {
      assert.ok(error instanceof Error);
      assert.match(error.message, /no canonical events/);
      assert.match(error.message, /Raw session copy preserved at /);
      return true;
    }
  );
});

test("codex: all-harness session fails loud with no canonical events", async function () {
  const rawPath = writeSession(
    "cx-all-harness.jsonl",
    Array.from({ length: 3 }, (_, i) => cxHarnessLine(i + 1))
  );
  await assert.rejects(
    importCodexSession({ rawPath, outDir: path.join(tmpRoot, "out-cx-harness") }),
    /no canonical events/
  );
});

test("claude-code: >=80% unmapped session raises degradation warning in stats and mapping.jsonl", async function () {
  const rawPath = writeSession("cc-degraded.jsonl", [
    ccUserLine("first real turn"),
    ccUserLine("second real turn"),
    ...Array.from({ length: 9 }, ccHarnessLine)
  ]);
  const stats = await importClaudeCodeSession({ rawPath, outDir: path.join(tmpRoot, "out-cc-degraded") });
  // 2 real + 9 harness lines: unmapped ratio = 9 / 11 ~= 0.818 >= 0.8.
  assert.equal(stats.parsedLines, 11);
  assert.equal(stats.unmappedLines, 9);
  assert.ok(stats.unmappedLines / stats.parsedLines >= 0.8);
  assert.ok(typeof stats.degradationWarning === "string" && stats.degradationWarning.length > 0);
  assert.match(stats.degradationWarning, /preserved in the raw layer/);
  assert.ok(readMapping(stats).includes('"kind":"degradation-warning"'));
});

test("claude-code: below-threshold unmapped session stays silent", async function () {
  const rawPath = writeSession("cc-healthy.jsonl", [
    ccUserLine("first real turn"),
    ccUserLine("second real turn"),
    ...Array.from({ length: 3 }, ccHarnessLine)
  ]);
  const stats = await importClaudeCodeSession({ rawPath, outDir: path.join(tmpRoot, "out-cc-healthy") });
  // 2 real + 3 harness lines: unmapped ratio = 3 / 5 = 0.6 < 0.8 (healthy-session anchor ~0.63).
  assert.equal(stats.parsedLines, 5);
  assert.equal(stats.unmappedLines, 3);
  assert.ok(stats.unmappedLines / stats.parsedLines < 0.8);
  assert.equal(stats.degradationWarning, undefined);
  assert.ok(!readMapping(stats).includes("degradation-warning"));
});

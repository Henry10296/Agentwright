// finishReason inference tests (schema 0.0.6, design candidate C): raw-layer
// inference of how a session ended — three branches, codex always unknown, and
// the F3 anti-override guarantee (the declared --status never affects the
// inference). Frozen rule: test-results/p5-exposure/finish-reason-criteria-frozen.md.
import assert from "node:assert/strict";
import { test, after } from "node:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createClaudeCodeAdapter, importClaudeCodeSession, importCodexSession } from "../dist/index.js";
import { generateMarkdownReport } from "../../report/dist/index.js";

const tmpRoot = mkdtempSync(path.join(os.tmpdir(), "aw-finish-reason-"));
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

function ccAssistantLine(text) {
  seq += 1;
  return JSON.stringify({
    type: "assistant",
    uuid: "a" + seq,
    timestamp: "2026-01-01T00:00:01.000Z",
    message: { role: "assistant", content: [{ type: "text", text }] }
  });
}

function ccToolResultUserLine(toolCallId, outputText) {
  seq += 1;
  return JSON.stringify({
    type: "user",
    uuid: "u" + seq,
    timestamp: "2026-01-01T00:00:02.000Z",
    message: {
      role: "user",
      content: [{ type: "tool_result", tool_use_id: toolCallId, content: outputText }]
    }
  });
}

function writeSession(name, lines) {
  const filePath = path.join(tmpRoot, name);
  writeFileSync(filePath, lines.join("\n") + "\n", "utf8");
  return filePath;
}

async function importTrace(name, lines, options = {}) {
  const rawPath = writeSession(name, lines);
  const outDir = path.join(tmpRoot, "out-" + name.replace(/\.jsonl$/, ""));
  const stats = await importClaudeCodeSession({ rawPath, outDir, ...options });
  return JSON.parse(readFileSync(stats.outPaths.trace, "utf8"));
}

const MARKER = "[Request interrupted by user]";
const MARKER_TOOL_USE = "[Request interrupted by user for tool use]";
const LONG_TEXT =
  "The migration is complete: both adapters now emit the canonical events, and the full test battery is green.";

test("claude-code: interrupt marker wins over later long assistant text (priority rule)", async () => {
  const trace = await importTrace("cc-interrupted.jsonl", [
    ccUserLine("please fix the bug"),
    ccAssistantLine(LONG_TEXT),
    ccUserLine(MARKER),
    ccAssistantLine(LONG_TEXT)
  ]);
  assert.equal(trace.schemaVersion, "0.0.6");
  assert.equal(trace.result.finishReason, "interrupted");
  assert.ok(["passed", "failed", "blocked", "cancelled"].includes(trace.result.status), "status stays declared 4-value");
});

test("claude-code: no marker + closing assistant long text -> natural-end", async () => {
  const trace = await importTrace("cc-natural-end.jsonl", [
    ccUserLine("please fix the bug"),
    ccAssistantLine(LONG_TEXT)
  ]);
  assert.equal(trace.result.finishReason, "natural-end");
});

test("claude-code: no marker + only short assistant texts -> unknown", async () => {
  const trace = await importTrace("cc-unknown.jsonl", [
    ccUserLine("please fix the bug"),
    ccAssistantLine("ok"),
    ccAssistantLine("done")
  ]);
  assert.equal(trace.result.finishReason, "unknown");
});

test("claude-code: second marker form counts; tool_result mentions do not (false-positive exclusion)", async () => {
  // Form 2 also triggers.
  const form2 = await importTrace("cc-marker-form2.jsonl", [
    ccUserLine("run the tests"),
    ccUserLine(MARKER_TOOL_USE)
  ]);
  assert.equal(form2.result.finishReason, "interrupted");

  // A tool_result payload quoting the marker is NOT a marker (S1b exclusion);
  // a long text block merely mentioning the phrase is excluded by the length cap.
  const trace = await importTrace("cc-tool-result-mention.jsonl", [
    ccUserLine("check the log"),
    ccToolResultUserLine("t1", "the transcript shows [Request interrupted by user] was pressed earlier"),
    ccUserLine("[Request interrupted by user] markers appear in transcripts and are preserved for audit purposes"),
    ccAssistantLine(LONG_TEXT)
  ]);
  assert.equal(trace.result.finishReason, "natural-end");
});

test("codex: always unknown, even when a user message quotes the marker (F10)", async () => {
  seq += 1;
  const rawPath = writeSession("cx-unknown.jsonl", [
    JSON.stringify({
      timestamp: "2026-01-01T00:00:00.000Z",
      ordinal: 1,
      type: "response_item",
      payload: { type: "message", role: "user", content: [{ type: "input_text", text: MARKER }] }
    }),
    JSON.stringify({
      timestamp: "2026-01-01T00:00:01.000Z",
      ordinal: 2,
      type: "response_item",
      payload: { type: "message", role: "assistant", content: [{ type: "output_text", text: LONG_TEXT }] }
    })
  ]);
  const stats = await importCodexSession({ rawPath, outDir: path.join(tmpRoot, "out-cx-unknown") });
  const trace = JSON.parse(readFileSync(stats.outPaths.trace, "utf8"));
  assert.equal(trace.schemaVersion, "0.0.6");
  assert.equal(trace.result.finishReason, "unknown");
  assert.equal(trace.result.status, "cancelled");
});

test("F3 anti-override: declared --status never affects the inference; report warns on conflict", async () => {
  const trace = await importTrace("cc-anti-override.jsonl", [
    ccUserLine("please fix the bug"),
    ccUserLine(MARKER),
    ccAssistantLine(LONG_TEXT)
  ], { finishStatus: "passed" });
  // Declared stays declared; inference stays inference — physically separate fields.
  assert.equal(trace.result.status, "passed");
  assert.equal(trace.result.finishReason, "interrupted");

  const report = generateMarkdownReport(trace);
  assert.match(report, /- Finish reason: interrupted \(inferred from the raw session layer/);
  assert.match(report, /- Warning: declared run status "passed" contradicts the raw-layer finish inference "interrupted"/);
});

test("adapter hook unit: three branches directly on synthetic records", () => {
  const adapter = createClaudeCodeAdapter();
  const rec = (type, content) => ({ type, uuid: "x" + (seq += 1), message: { content } });
  assert.equal(adapter.inferFinishReason([rec("user", "task")]), "unknown");
  assert.equal(adapter.inferFinishReason([rec("user", MARKER)]), "interrupted");
  assert.equal(adapter.inferFinishReason([rec("assistant", [{ type: "text", text: LONG_TEXT }])]), "natural-end");
  // Recovery shape: marker mid-session, long assistant text after — still interrupted.
  assert.equal(
    adapter.inferFinishReason([rec("user", "task"), rec("user", MARKER), rec("assistant", [{ type: "text", text: LONG_TEXT }])]),
    "interrupted"
  );
});

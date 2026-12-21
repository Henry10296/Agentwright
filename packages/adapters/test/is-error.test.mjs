// S1 adapter signal tests (zero-vocab retirement, frozen criteria
// test-results/zero-vocab/criteria-frozen.md §1.1): the claude-code adapter maps
// the platform's structural `is_error` boolean on tool_result blocks into the
// additive optional `failed: true` field on `tool_call.completed` — written on
// failure ONLY; absence = outcome unknown (legacy traces predate the field) and
// is treated permissively downstream. The result TEXT is never matched (zero-
// vocabulary binding): a failed result whose text says "ok" still carries the
// failure bit, and a successful result whose text says "error" carries none.
import assert from "node:assert/strict";
import { test, after } from "node:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { assertAgentEvent } from "../../core/dist/index.js";
import { createClaudeCodeAdapter, importClaudeCodeSession } from "../dist/index.js";

const tmpRoot = mkdtempSync(path.join(os.tmpdir(), "aw-is-error-"));
after(function () {
  rmSync(tmpRoot, { recursive: true, force: true });
});

let seq = 0;
const line = (rec) => JSON.stringify(rec);

function assistantToolUse(toolCallId, tool = "Bash") {
  seq += 1;
  return line({
    type: "assistant",
    uuid: "a" + seq,
    timestamp: "2026-01-01T00:00:01.000Z",
    message: { role: "assistant", content: [{ type: "tool_use", id: toolCallId, name: tool, input: { command: "npm test" } }] }
  });
}

function userToolResult(toolCallId, content, isError) {
  seq += 1;
  return line({
    type: "user",
    uuid: "u" + seq,
    timestamp: "2026-01-01T00:00:02.000Z",
    message: {
      role: "user",
      content: [
        isError === undefined
          ? { type: "tool_result", tool_use_id: toolCallId, content }
          : { type: "tool_result", tool_use_id: toolCallId, content, is_error: isError }
      ]
    }
  });
}

async function importSession(name, lines) {
  const rawPath = path.join(tmpRoot, name);
  writeFileSync(rawPath, lines.join("\n") + "\n", "utf8");
  return importClaudeCodeSession({ rawPath, outDir: path.join(tmpRoot, "out-" + name), task: "is-error probe" });
}

const completedOf = (trace, toolCallId) =>
  trace.events.find((event) => event.type === "tool_call.completed" && event.toolCallId === toolCallId);

test("S1: is_error:true maps to failed:true on tool_call.completed (text says ok — text is never read)", async () => {
  const stats = await importSession("failed.jsonl", [
    line({ type: "user", uuid: "u0", timestamp: "2026-01-01T00:00:00.000Z", message: { role: "user", content: "run the tests" } }),
    assistantToolUse("tc-fail"),
    userToolResult("tc-fail", "ok (Exit code 3 recorded separately)", true)
  ]);
  const trace = JSON.parse(readFileSync(stats.outPaths.trace, 'utf8'));
  const completed = completedOf(trace, "tc-fail");
  assert.ok(completed, "the completed pair exists");
  assert.equal(completed.failed, true, "the platform failure bit lands as failed:true");
});

test("S1: is_error absent (success) maps to NO failed field (absence = unknown-outcome channel untouched)", async () => {
  const stats = await importSession("passed.jsonl", [
    line({ type: "user", uuid: "u0", timestamp: "2026-01-01T00:00:00.000Z", message: { role: "user", content: "run the tests" } }),
    assistantToolUse("tc-pass"),
    userToolResult("tc-pass", "3 passed")
  ]);
  const trace = JSON.parse(readFileSync(stats.outPaths.trace, 'utf8'));
  const completed = completedOf(trace, "tc-pass");
  assert.ok(completed, "the completed pair exists");
  assert.equal(completed.failed, undefined, "success is never encoded — no failed:false");
});

test("S1: text says error but is_error absent → NO failed field (zero-vocabulary: only the bit counts)", async () => {
  const stats = await importSession("noisy.jsonl", [
    line({ type: "user", uuid: "u0", timestamp: "2026-01-01T00:00:00.000Z", message: { role: "user", content: "run the tests" } }),
    assistantToolUse("tc-noisy"),
    userToolResult("tc-noisy", "error: no tests found, all good otherwise")
  ]);
  const trace = JSON.parse(readFileSync(stats.outPaths.trace, 'utf8'));
  const completed = completedOf(trace, "tc-noisy");
  assert.ok(completed, "the completed pair exists");
  assert.equal(completed.failed, undefined, "output TEXT never produces the failure bit (zero-vocab binding)");
});

test("S1: the adapter-produced events pass the core schema assertion (additive field accepted)", () => {
  const adapter = createClaudeCodeAdapter();
  const events = [];
  const ctx = {
    runId: "run-is-error",
    maxContentChars: 4000,
    stats: { toolCallsCompleted: 0 },
    emit: (event) => events.push(event),
    meta: () => {},
    skip: () => {}
  };
  // The pairing state lives per adapter instance: the tool_use must precede the
  // tool_result for a completed pair to exist.
  adapter.mapRecord(
    {
      type: "assistant",
      uuid: "a1",
      timestamp: "2026-01-01T00:00:01.000Z",
      message: { role: "assistant", content: [{ type: "tool_use", id: "tc1", name: "Bash", input: { command: "npm test" } }] }
    },
    { ...ctx, lineNumber: 1 }
  );
  adapter.mapRecord(
    {
      type: "user",
      uuid: "u1",
      timestamp: "2026-01-01T00:00:02.000Z",
      message: { role: "user", content: [{ type: "tool_result", tool_use_id: "tc1", content: "boom", is_error: true }] }
    },
    { ...ctx, lineNumber: 2 }
  );
  const completed = events.find((event) => event.type === "tool_call.completed");
  assert.equal(completed.failed, true);
  assert.doesNotThrow(() => assertAgentEvent(completed), "failed:true passes the core event assertion");
  assert.throws(
    () => assertAgentEvent({ ...completed, failed: false }),
    /failed must be true/,
    "failed:false is schema-invalid (failure-only field)"
  );
});

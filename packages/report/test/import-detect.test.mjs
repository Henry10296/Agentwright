import assert from "node:assert/strict";
import test from "node:test";
import { detectAdapter } from "../dist/commands/import.js";

const codexLine = JSON.stringify({
  timestamp: "2026-01-11T16:07:48.000Z",
  ordinal: 0,
  type: "session_meta",
  payload: { id: "session_1" }
});
const claudeLine = JSON.stringify({ uuid: "u1", parentUuid: null, sessionId: "session_1" });

test("detectAdapter sends .zst files to the codex converter without parsing", () => {
  assert.equal(detectAdapter("rollout-2026-01-11.jsonl.zst", "not even json"), "codex");
});

test("detectAdapter recognizes codex records by the payload/ordinal discriminator", () => {
  assert.equal(detectAdapter("session.jsonl", codexLine), "codex");
  // "compacted" records carry no payload in the wild - the ordinal key must catch them.
  assert.equal(detectAdapter("session.jsonl", JSON.stringify({ type: "compacted", ordinal: 7 })), "codex");
});

test("detectAdapter recognizes claude-code records by session identity keys", () => {
  assert.equal(detectAdapter("session.jsonl", claudeLine), "claude-code");
  // parentUuid is absent on some real lines (first line, sidechain entries) - sessionId alone must suffice.
  assert.equal(detectAdapter("session.jsonl", JSON.stringify({ uuid: "u1", sessionId: "s1" })), "claude-code");
  assert.equal(detectAdapter("session.jsonl", JSON.stringify({ sessionId: "s1", type: "user" })), "claude-code");
});

test("detectAdapter fails loudly on a non-JSON first line", () => {
  assert.throws(() => detectAdapter("session.jsonl", "not json"), /Pass --adapter/);
});

test("detectAdapter fails loudly on records carrying no adapter signature", () => {
  assert.throws(() => detectAdapter("session.jsonl", JSON.stringify({ type: "session_meta" })), /Pass --adapter/);
  assert.throws(() => detectAdapter("session.jsonl", JSON.stringify({ role: "user", content: "hi" })), /Pass --adapter/);
  assert.throws(() => detectAdapter("session.jsonl", "{}"), /Pass --adapter/);
});

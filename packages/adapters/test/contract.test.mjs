// Real-adapter contract acceptance: claude-code and codex must pass every SPEC §3
// discipline check the adapter-sdk contract suite asserts (import success, contract
// declaration, dual checksums, provenance round-trip, unknown preservation, pairing
// integrity, format-drift guard, empty-session guard), against the fixture sessions
// under test/fixtures/.
import assert from "node:assert/strict";
import { test } from "node:test";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createClaudeCodeAdapter, createCodexAdapter, runAdapterContractChecks } from "../dist/index.js";

const here = path.dirname(fileURLToPath(import.meta.url));

function fixturesFor(platform) {
  const dir = path.join(here, "fixtures", platform);
  return {
    happy: path.join(dir, "happy.jsonl"),
    drifted: path.join(dir, "drifted.jsonl"),
    empty: path.join(dir, "empty.jsonl"),
    unpaired: path.join(dir, "unpaired.jsonl")
  };
}

async function assertAllContractChecksPass(label, makeAdapter, fixtures) {
  const results = await runAdapterContractChecks(makeAdapter, fixtures);
  const failed = results.filter((result) => !result.ok);
  assert.deepEqual(failed, [], `${label} failed checks: ${failed.map((f) => `${f.name}: ${f.detail ?? ""}`).join("; ")}`);
}

test("claude-code adapter passes all adapter contract checks", async function () {
  await assertAllContractChecksPass("claude-code", () => createClaudeCodeAdapter(), fixturesFor("claude-code"));
});

test("codex adapter passes all adapter contract checks", async function () {
  await assertAllContractChecksPass("codex", () => createCodexAdapter(), fixturesFor("codex"));
});

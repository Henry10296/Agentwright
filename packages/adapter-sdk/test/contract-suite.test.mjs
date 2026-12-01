// Adapter-sdk contract suite self-test: the mock adapter (mapping differences only)
// must pass all 8 SPEC §3 discipline checks, and the mock must register into the
// adapter registry and be detected by its first-line signature.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { detectAdapterFor, registerAdapter, runAdapterContractChecks } from "../dist/index.js";
import { createMockAdapter } from "./_helpers/mock-adapter.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const fixture = (name) => path.join(here, "fixtures", "mock", name);
const fixtures = {
  happy: fixture("happy.jsonl"),
  drifted: fixture("drifted.jsonl"),
  empty: fixture("empty.jsonl"),
  unpaired: fixture("unpaired.jsonl")
};

const EXPECTED_CHECK_NAMES = [
  "import-succeeds",
  "non-vacuous-contract",
  "dual-checksum",
  "round-trip-provenance",
  "unknown-preservation",
  "pairing-integrity",
  "rejects-drifted-format",
  "rejects-empty-session"
];

test("mock adapter passes all adapter-sdk contract checks", async function () {
  const results = await runAdapterContractChecks(() => createMockAdapter(), fixtures);
  assert.deepEqual(
    results.map((result) => result.name),
    EXPECTED_CHECK_NAMES,
    "contract suite must return the fixed set of named checks"
  );
  const failed = results.filter((result) => !result.ok);
  assert.deepEqual(failed, [], `failed checks: ${failed.map((f) => `${f.name}: ${f.detail ?? ""}`).join("; ")}`);
});

test("mock adapter registers and is detected by first-line signature", function () {
  registerAdapter(createMockAdapter());
  const firstLine = readFileSync(fixtures.happy, "utf8").split(/\r?\n/)[0];
  const detected = detectAdapterFor(fixtures.happy, firstLine);
  assert.equal(detected.name, "mock-agent");
});

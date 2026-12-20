// P5 registry pin (CHANGELOG "pending P5"): the CI assertion lives here — the live
// registry hash must equal PINNED_HASH, so any predicate/desugar/evaluator-constant
// change fails npm test until REGISTRY_VERSION is bumped and the regen script re-pins.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";
import test from "node:test";

import {
  assertRegistryPinned,
  buildJudgedWith,
  compilePredicateTableHash,
  PINNED_HASH,
  REGISTRY_VERSION,
  TRACE_SCHEMA_VERSION
} from "../../dist/eval/registry-meta.js";
import { PREDICATES } from "../../dist/eval/predicates.js";

const execFileAsync = promisify(execFile);

test("registry pin: live hash equals PINNED_HASH (the CI assertion)", () => {
  assert.doesNotThrow(() => assertRegistryPinned());
  assert.equal(compilePredicateTableHash(), PINNED_HASH);
});

test("compilePredicateTableHash is deterministic within a process", () => {
  assert.equal(compilePredicateTableHash(), compilePredicateTableHash());
});

test("compilePredicateTableHash is deterministic across independent processes", async () => {
  const metaPath = fileURLToPath(new URL("../../dist/eval/registry-meta.js", import.meta.url));
  const snippet = [
    "const { pathToFileURL } = await import('node:url');",
    "const m = await import(pathToFileURL(process.argv[1]).href);",
    "console.log(m.compilePredicateTableHash());"
  ].join("\n");
  const { stdout } = await execFileAsync(process.execPath, ["--input-type=module", "-e", snippet, metaPath]);
  assert.equal(stdout.trim(), compilePredicateTableHash());
});

test("assertRegistryPinned rejects a wrong pinned hash with bump + regen guidance", () => {
  assert.throws(
    () => assertRegistryPinned("0".repeat(64)),
    (error) => {
      const message = error.message;
      return /registry hash mismatch/.test(message) && /REGISTRY_VERSION/.test(message) && /regen-registry-hash/.test(message);
    }
  );
});

test("hash tracks the predicate table: a probe predicate flips it, restoring un-flips", () => {
  const baseline = compilePredicateTableHash();
  const probe = "zz-hash-probe";
  PREDICATES.set(probe, PREDICATES.get("kind"));
  try {
    assert.notEqual(compilePredicateTableHash(), baseline);
  } finally {
    PREDICATES.delete(probe);
  }
  assert.equal(compilePredicateTableHash(), baseline);
  assert.doesNotThrow(() => assertRegistryPinned());
});

test("judgedWith stamp carries schema, contract, registry version, and the live hash", () => {
  const stamp = buildJudgedWith("0.0.4");
  assert.equal(stamp.schemaVersion, TRACE_SCHEMA_VERSION);
  assert.equal(stamp.schemaVersion, "0.0.7");
  assert.equal(stamp.contractVersion, "0.0.4");
  assert.equal(stamp.registryVersion, REGISTRY_VERSION);
  assert.equal(stamp.predicateTableHash, compilePredicateTableHash());
  const noContract = buildJudgedWith(null);
  assert.equal(noContract.contractVersion, null);
});

test("REGISTRY_VERSION is a positive integer (bump protocol counter)", () => {
  assert.equal(Number.isInteger(REGISTRY_VERSION), true);
  assert.ok(REGISTRY_VERSION >= 1);
});

test("shipped esbuild bundle hashes the registry identically to the tsc dist (build-context parity)", { skip: !bundleAvailable() }, async () => {
  const bundle = await import(bundleUrl());
  assert.equal(
    bundle.compilePredicateTableHash(),
    PINNED_HASH,
    "the shipped CLI bundle must pin the same registry hash as the workspace build"
  );
});

function bundleAvailable() {
  try {
    return existsSync(fileURLToPath(new URL("../../../../dist/index.js", import.meta.url)));
  } catch {
    return false;
  }
}

function bundleUrl() {
  return pathToFileURL(fileURLToPath(new URL("../../../../dist/index.js", import.meta.url))).href;
}

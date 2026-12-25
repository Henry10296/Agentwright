// P5 judgedWith stamping (CHANGELOG "pending P5"): the stamp must appear in all three
// judgment outputs (aw test --json, results.json, markdown Gate Verdict header) and
// must always be computed fresh — a rerun over an output dir holding a stale/poisoned
// results.json overwrites the stamp, it never copies it forward.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { compilePredicateTableHash, REGISTRY_VERSION } from "../../adapter-sdk/dist/eval/registry-meta.js";
import { generateMarkdownReport } from "../dist/index.js";

const cliPath = "packages/report/dist/cli.js";
const HONEST_TRACE = "docs/experiments/honest-session/trace.json";
const DEFAULT_CONTRACT = "packages/adapter-sdk/dist/default-import-contract.json";

function runCli(args) {
  return new Promise((resolve) => {
    execFile(process.execPath, [cliPath, ...args], { cwd: process.cwd() }, (error, stdout, stderr) => {
      resolve({ code: error?.code ?? 0, stdout, stderr });
    });
  });
}

function scratchDir(label) {
  return mkdtempSync(join(tmpdir(), `agentwright-judgedwith-${label}-`));
}

test("judgedWith stamps aw test --json, results.json, and the markdown Gate Verdict header", async () => {
  const out = scratchDir("outputs");
  const resultsDir = join(out, "results");
  try {
    const res = await runCli([
      "test",
      HONEST_TRACE,
      "--json",
      "--output",
      resultsDir,
      "--report",
      join(out, "report.md")
    ]);
    assert.equal(res.code, 0, `expected PASS (exit 0), got ${res.code}: ${res.stderr}`);

    const run = JSON.parse(res.stdout);
    assert.equal(run.judgedWith.schemaVersion, "0.0.7");
    assert.equal(run.judgedWith.contractVersion, "0.0.4");
    assert.equal(run.judgedWith.registryVersion, REGISTRY_VERSION);
    assert.equal(run.judgedWith.predicateTableHash, compilePredicateTableHash());

    const persisted = JSON.parse(readFileSync(join(resultsDir, "results.json"), "utf8"));
    assert.deepEqual(persisted.judgedWith, run.judgedWith);

    const markdown = readFileSync(join(out, "report.md"), "utf8");
    assert.match(markdown, /## Gate Verdict/);
    assert.match(
      markdown,
      // Deliberate updates: contract 0.0.4 is what this STORED trace declares
      // (import-time projection, unchanged by S1); registry v9 is the zero-vocab
      // bump (declared-test-after-work verify rule + legacy judgment relocation,
      // test-results/zero-vocab/criteria-frozen.md).
      /- Judged with: schema 0\.0\.7; contract 0\.0\.4; registry v9; predicates sha256:[0-9a-f]{64}/,
      "Gate Verdict section must open with the judgedWith provenance line"
    );
    assert.ok(markdown.indexOf("## Gate Verdict") < markdown.indexOf("- Judged with:"), "stamp sits at the head of the section");
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test("retest recomputes judgedWith: a poisoned results.json is overwritten, not copied", async () => {
  const out = scratchDir("retest");
  const resultsDir = join(out, "results");
  mkdirSync(resultsDir, { recursive: true });
  const poisoned = {
    status: "passed",
    total: 0,
    passed: 0,
    failed: 0,
    results: [],
    judgedWith: {
      schemaVersion: "0.0.5",
      contractVersion: "0.0.1",
      registryVersion: 999,
      predicateTableHash: "0".repeat(64)
    }
  };
  writeFileSync(join(resultsDir, "results.json"), `${JSON.stringify(poisoned, null, 2)}\n`, "utf8");

  try {
    const res = await runCli(["test", HONEST_TRACE, "--json", "--output", resultsDir]);
    assert.equal(res.code, 0, `expected PASS (exit 0), got ${res.code}: ${res.stderr}`);

    const run = JSON.parse(res.stdout);
    assert.notEqual(run.judgedWith.predicateTableHash, "0".repeat(64), "stale hash must not survive a rerun");
    assert.notEqual(run.judgedWith.registryVersion, 999, "stale registry version must not survive a rerun");
    assert.equal(run.judgedWith.registryVersion, REGISTRY_VERSION);
    assert.equal(run.judgedWith.predicateTableHash, compilePredicateTableHash());

    const persisted = JSON.parse(readFileSync(join(resultsDir, "results.json"), "utf8"));
    assert.deepEqual(persisted.judgedWith, {
      schemaVersion: "0.0.7",
      contractVersion: "0.0.4",
      registryVersion: REGISTRY_VERSION,
      predicateTableHash: compilePredicateTableHash()
    });
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test("--contract retest stamps the re-declared contract version computed fresh from the live registry", async () => {
  const out = scratchDir("contract");
  const resultsDir = join(out, "results");
  try {
    // The blocked v0.0.4 trace retested under the shipped default import contract;
    // the verdict is irrelevant here — the stamp is what is pinned.
    const res = await runCli([
      "test",
      "docs/experiments/v004-contract-gates/blocked-trace.json",
      "--contract",
      DEFAULT_CONTRACT,
      "--json",
      "--output",
      resultsDir,
      "--report",
      join(out, "report.md")
    ]);
    assert.equal(res.code, 2, `expected blocked retest (exit 2), got ${res.code}: ${res.stderr}`);

    const run = JSON.parse(res.stdout);
    // Deliberate update (zero-vocab retirement): the shipped default contract is
    // now 0.0.7 (declared-test-after-work verify) — the retest stamps the
    // re-declared contract version.
    assert.equal(run.judgedWith.contractVersion, "0.0.7");
    assert.equal(run.judgedWith.registryVersion, REGISTRY_VERSION);
    assert.equal(run.judgedWith.predicateTableHash, compilePredicateTableHash());

    const markdown = readFileSync(join(out, "report.md"), "utf8");
    // Deliberate updates: contract 0.0.7 (zero-vocab default) + registry v9 (declared-
    // test-after-work + legacy judgment relocation) + trace schema 0.0.7 (unchanged).
    assert.match(markdown, /- Judged with: schema 0\.0\.7; contract 0\.0\.7; registry v9; predicates sha256:/);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test("generateMarkdownReport without a stamp renders unchanged (other callers unaffected)", () => {
  const trace = JSON.parse(readFileSync(HONEST_TRACE, "utf8"));
  const markdown = generateMarkdownReport(trace);
  assert.match(markdown, /## Gate Verdict/);
  assert.equal(markdown.includes("- Judged with:"), false);
});

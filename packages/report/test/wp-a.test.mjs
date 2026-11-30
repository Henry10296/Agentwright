import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { detectAdapter } from "../dist/commands/import.js";
import { checkCommand } from "../dist/commands/check.js";
import { hookCommand } from "../dist/commands/hook.js";

const cliPath = "packages/report/dist/cli.js";
const MARKER_BEGIN = "# >>> agentwright-gate >>>";
const MARKER_END = "# <<< agentwright-gate <<<";

test("detectAdapter maps file signatures to adapters", () => {
  assert.equal(detectAdapter("session.jsonl.zst", "anything at all"), "codex");
  assert.equal(detectAdapter("session.jsonl", '{"uuid":"u1","parentUuid":"p1"}'), "claude-code");
  assert.equal(
    detectAdapter("session.jsonl", '{"timestamp":"2026-01-01T00:00:00Z","ordinal":0,"type":"session_meta","payload":{}}'),
    "codex"
  );
  assert.throws(() => detectAdapter("session.jsonl", "not json"), /Pass --adapter/);
});

test("detectAdapter recognizes real Claude Code and Codex first lines", () => {
  const claudeCodeFirstLine = '{"type":"queue-operation","operation":"enqueue","sessionId":"s"}';
  const codexFirstLine = '{"timestamp":"2026-01-01T00:00:00Z","ordinal":0,"type":"session_meta","payload":{"session_id":"x"}}';

  assert.equal(detectAdapter("session.jsonl", claudeCodeFirstLine), "claude-code");
  assert.equal(detectAdapter("session.jsonl", codexFirstLine), "codex");
});

test("hook install writes the managed gate block into a fresh pre-commit hook", async () => {
  const repo = fakeRepo();
  const prevCwd = process.cwd();
  process.chdir(repo);

  try {
    await hookCommand.run(["install"]);

    const content = readFileSync(join(repo, ".git", "hooks", "pre-commit"), "utf8");
    assert.match(content, /# >>> agentwright-gate >>>/);
    assert.match(content, /# <<< agentwright-gate <<</);
    assert.match(content, /aw test \|\| exit/);
  } finally {
    process.chdir(prevCwd);
    rmSync(repo, { recursive: true, force: true });
  }
});

test("hook install refuses to overwrite a foreign pre-commit hook", async () => {
  const repo = fakeRepo();
  const foreign = "#!/bin/sh\necho custom hook\n";
  const prevCwd = process.cwd();
  process.chdir(repo);

  try {
    writeFileSync(join(repo, ".git", "hooks", "pre-commit"), foreign, "utf8");

    await assert.rejects(() => hookCommand.run(["install"]), /will not overwrite/);
    assert.equal(readFileSync(join(repo, ".git", "hooks", "pre-commit"), "utf8"), foreign);
  } finally {
    process.chdir(prevCwd);
    rmSync(repo, { recursive: true, force: true });
  }
});

test("hook uninstall removes only the managed block and keeps foreign content", async () => {
  const repo = fakeRepo();
  const foreign = "#!/bin/sh\necho custom hook\n";
  const withBlock = `${foreign}${MARKER_BEGIN}\n  aw test || exit $?\n${MARKER_END}\n`;
  const prevCwd = process.cwd();
  process.chdir(repo);

  try {
    writeFileSync(join(repo, ".git", "hooks", "pre-commit"), foreign, "utf8");
    await assert.rejects(() => hookCommand.run(["install"]), /will not overwrite/);

    writeFileSync(join(repo, ".git", "hooks", "pre-commit"), withBlock, "utf8");
    await hookCommand.run(["uninstall"]);

    const after = readFileSync(join(repo, ".git", "hooks", "pre-commit"), "utf8");
    assert.equal(after.includes(MARKER_BEGIN), false);
    assert.equal(after.includes("echo custom hook"), true);
  } finally {
    process.chdir(prevCwd);
    rmSync(repo, { recursive: true, force: true });
  }
});

test("check --reporter json prints a GateCheckResult JSON payload in-process", async () => {
  const tracePath = "docs/experiments/v005-self-reflection/self-correcting.trace.json";
  const logs = [];
  const originalLog = console.log;
  const prevExitCode = process.exitCode;

  try {
    console.log = (...parts) => logs.push(parts.join(" "));
    await checkCommand.run(["commit", tracePath, "--reporter", "json"]);
  } finally {
    console.log = originalLog;
    process.exitCode = prevExitCode;
  }

  const payload = JSON.parse(logs.join("\n"));
  assert.ok(payload.status === "passed" || payload.status === "failed");
});

test("agentwright check --json prints GateCheckResult JSON over the CLI", async () => {
  const tracePath = "docs/experiments/v005-self-reflection/self-correcting.trace.json";

  const flagFirst = await runCli(["check", "commit", "--json", tracePath]);
  assert.equal(flagFirst.code === 0 || flagFirst.code === 2, true);
  const flagFirstPayload = JSON.parse(flagFirst.stdout);
  assert.ok(flagFirstPayload.status === "passed" || flagFirstPayload.status === "failed");

  const reporterLast = await runCli(["check", "commit", tracePath, "--reporter", "json"]);
  assert.equal(reporterLast.code === 0 || reporterLast.code === 2, true);
  const reporterLastPayload = JSON.parse(reporterLast.stdout);
  assert.ok(reporterLastPayload.status === "passed" || reporterLastPayload.status === "failed");
});

function fakeRepo() {
  const repo = mkdtempSync(join(tmpdir(), "agentwright-wp-a-hook-"));
  mkdirSync(join(repo, ".git", "hooks"), { recursive: true });
  return repo;
}

function runCli(args) {
  return new Promise((resolve) => {
    execFile(process.execPath, [cliPath, ...args], { cwd: process.cwd() }, (error, stdout, stderr) => {
      resolve({ code: error?.code ?? 0, stdout, stderr });
    });
  });
}

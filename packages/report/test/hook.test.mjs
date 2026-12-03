import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const cliPath = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
const MARKER_BEGIN = "# >>> agentwright-gate >>>";
const MARKER_END = "# <<< agentwright-gate <<<";

function runCli(args, cwd) {
  return new Promise((resolve) => {
    execFile(process.execPath, [cliPath, ...args], { cwd, env: runCliEnv(cwd) }, (error, stdout, stderr) => {
      resolve({ code: error?.code ?? 0, stdout, stderr });
    });
  });
}

// Isolate from ancestor git repositories: `git rev-parse` walks upward from cwd,
// so a temp dir under a repo (leaked TMP/GIT_* env, CI layouts) made the
// "requires a git repository" test see a repo that is not its own.
function runCliEnv(cwd) {
  return { ...process.env, GIT_CEILING_DIRECTORIES: cwd };
}

function makeTempGitRepo() {
  const dir = mkdtempSync(join(tmpdir(), "aw-hook-test-"));
  mkdirSync(join(dir, ".git", "hooks"), { recursive: true });
  return dir;
}

function hookPath(dir) {
  return join(dir, ".git", "hooks", "pre-commit");
}

test("aw hook install writes a managed pre-commit gate into an empty repository", async () => {
  const dir = makeTempGitRepo();
  try {
    const result = await runCli(["hook", "install"], dir);
    const content = readFileSync(hookPath(dir), "utf8");

    assert.equal(result.code, 0);
    assert.match(result.stdout, /gate installed/);
    assert.match(content, /^#!\/bin\/sh\n/);
    assert.ok(content.includes(MARKER_BEGIN));
    assert.ok(content.includes(MARKER_END));
    assert.match(content, /aw test/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("aw hook install is idempotent (never duplicates the managed block)", async () => {
  const dir = makeTempGitRepo();
  try {
    await runCli(["hook", "install"], dir);
    const second = await runCli(["hook", "install"], dir);
    const content = readFileSync(hookPath(dir), "utf8");

    assert.equal(second.code, 0);
    assert.equal(content.split(MARKER_BEGIN).length - 1, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("aw hook install refuses to overwrite a foreign pre-commit hook", async () => {
  const dir = makeTempGitRepo();
  try {
    const foreign = "#!/bin/sh\nnpm test\n";
    writeFileSync(hookPath(dir), foreign, "utf8");

    const result = await runCli(["hook", "install"], dir);
    const after = readFileSync(hookPath(dir), "utf8");

    assert.equal(result.code, 1);
    assert.match(result.stderr, /will not overwrite/);
    assert.ok(result.stderr.includes(MARKER_BEGIN), "prints the block for manual wiring");
    assert.equal(after, foreign, "foreign hook must stay byte-identical");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("aw hook uninstall deletes a managed-only hook file", async () => {
  const dir = makeTempGitRepo();
  try {
    await runCli(["hook", "install"], dir);
    const result = await runCli(["hook", "uninstall"], dir);

    assert.equal(result.code, 0);
    assert.match(result.stdout, /empty hook deleted/);
    assert.equal(existsSync(hookPath(dir)), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("aw hook uninstall preserves foreign content merged with the managed block", async () => {
  const dir = makeTempGitRepo();
  try {
    // The realistic merge scenario: the user pasted the printed block into their own
    // hook (install refuses foreign hooks, so this state is always user-made).
    const merged = "#!/bin/sh\nnpm test\n" + `${MARKER_BEGIN}\nmanaged\n${MARKER_END}\n`;
    writeFileSync(hookPath(dir), merged, "utf8");

    const result = await runCli(["hook", "uninstall"], dir);
    const after = readFileSync(hookPath(dir), "utf8");

    assert.equal(result.code, 0);
    assert.match(result.stdout, /your own hook content is preserved/);
    assert.ok(after.startsWith("#!/bin/sh\nnpm test\n"));
    assert.ok(!after.includes(MARKER_BEGIN));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("aw hook uninstall is a no-op without a hook file", async () => {
  const dir = makeTempGitRepo();
  try {
    const result = await runCli(["hook", "uninstall"], dir);

    assert.equal(result.code, 0);
    assert.match(result.stdout, /nothing to uninstall/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("aw hook uninstall is a no-op for a hook without agentwright markers", async () => {
  const dir = makeTempGitRepo();
  try {
    const foreign = "#!/bin/sh\nnpm test\n";
    writeFileSync(hookPath(dir), foreign, "utf8");

    const result = await runCli(["hook", "uninstall"], dir);
    const after = readFileSync(hookPath(dir), "utf8");

    assert.equal(result.code, 0);
    assert.match(result.stdout, /No agentwright block found/);
    assert.equal(after, foreign);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("aw hook rejects missing or unknown subcommands", async () => {
  const dir = makeTempGitRepo();
  try {
    const bare = await runCli(["hook"], dir);
    const unknown = await runCli(["hook", "foo"], dir);

    assert.equal(bare.code, 1);
    assert.match(bare.stderr, /Usage: agentwright hook <install\|uninstall>/);
    assert.equal(unknown.code, 1);
    assert.match(unknown.stderr, /Usage: agentwright hook <install\|uninstall>/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("aw hook requires a git repository", async () => {
  const dir = mkdtempSync(join(tmpdir(), "aw-hook-nogit-"));
  try {
    const result = await runCli(["hook", "install"], dir);

    assert.equal(result.code, 1);
    assert.match(result.stderr, /Not inside a git repository/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

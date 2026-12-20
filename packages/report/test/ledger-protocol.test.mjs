// S2 aw init protocol distribution (M5/M6, LEDGER-PROMOTION-DESIGN.md v0.2 §7.5;
// frozen criteria ledger-promotion §3.6): `aw init` emits the standard ledger
// workflow notes — ledger path / plan BEFORE work / done at the end /
// same-string-form constraint / rewrite the ledger at session start — written as
// a paste-ready file (CLAUDE.md material) and printed.
//
// Runs the REAL CLI in an isolated tmp cwd (init writes into process.cwd(); the
// tmp dir keeps the repo root clean).
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const cliPath = fileURLToPath(new URL("../dist/cli.js", import.meta.url));

function runCliIn(cwd, args) {
  return new Promise((resolve) => {
    execFile(process.execPath, [cliPath, ...args], { cwd }, (error, stdout, stderr) => {
      resolve({ code: error?.code ?? 0, stdout, stderr });
    });
  });
}

test("aw init emits the ledger workflow protocol (M5/M6): file + console, frozen content list", async () => {
  const dir = mkdtempSync(join(tmpdir(), "aw-init-protocol-"));
  try {
    const res = await runCliIn(dir, ["init"]);
    assert.equal(res.code, 0, `init failed: ${res.stderr}`);

    // The protocol file lands beside the contract (paste-ready CLAUDE.md material).
    const protocolPath = join(dir, "agentwright-ledger-protocol.md");
    assert.ok(existsSync(protocolPath), "init must write agentwright-ledger-protocol.md");
    const notes = readFileSync(protocolPath, "utf8");

    // Frozen M5 content list: ledger path / plan 前置 / done 收尾 / 同串形态 / 开工重写账本 (M6).
    assert.match(notes, /\.agentwright\/ledger\.jsonl/, "the ledger path is named");
    assert.match(notes, /REWRITE the ledger from scratch/, "M6: session-start rewrite instruction");
    assert.match(notes, /Plan BEFORE work/, "plan-before-work");
    assert.match(notes, /Done at the end/, "done-at-the-end");
    assert.match(notes, /Same string form/, "the same-string-form constraint");
    assert.match(notes, /plan-unfulfilled/, "named failure codes teach the agent the stakes");
    assert.match(notes, /done-ungrounded/, "L4 named code present");
    assert.match(notes, /phantom-file/, "alignment named code present");
    assert.match(notes, /unreported-change/, "reverse coverage named code present");
    assert.match(notes, /amend/, "the amend line form is documented");

    // The console output carries the notes too (the immediate channel).
    assert.match(res.stdout, /Ledger protocol \(the gate enforces this\)/);
    assert.match(res.stdout, /agentwright-ledger-protocol\.md/);
    assert.match(res.stdout, /Plan BEFORE work/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

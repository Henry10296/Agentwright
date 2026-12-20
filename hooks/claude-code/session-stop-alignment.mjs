#!/usr/bin/env node
// SessionStop hook (S2 alignment chain, LEDGER-PROMOTION-DESIGN.md v0.2 §5/§7 B2 ①
// + §7.5 M7): freeze the external-truth reconciliation at session end — anti
// world-drift, design §5 "会话结束当下采集". Writes the alignment companion the
// import chain consumes as a trace companion artifact.
//
// Writes .agentwright/alignment/<sessionId>.json (sessionId-named per M7 —
// multi-window cross-pollution closed): { policy, sessionId, cwd, capturedAt,
// snapshot, terminal, doneTargets, badLedgerLines, phantom }.
//
// The HOOK is a collector; the JUDGMENT (eval/alignment-eval.ts) derives the
// real session change set and subtracts the done coverage at import/retest time.
// Phantom existence is checked HERE (Stop time) so the verdict never depends on
// the world at import time.
//
// Wire it in .claude/settings.json:
//   {"hooks":{"Stop":[{"hooks":[{"type":"command","command":"node <repo>/hooks/claude-code/session-stop-alignment.mjs"}]}]}}
//
// Parameterized (M7): the ledger path comes from agentwright.contract.json's
// ledger.path when present, else the default .agentwright/ledger.jsonl; the
// contract file lives in the session cwd (the hook runs there).
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { isAbsolute, join, resolve } from "node:path";

const POLICY = "alignment-contract-v1";
const DEFAULT_LEDGER = ".agentwright/ledger.jsonl";

function readStdinJson() {
  try {
    return JSON.parse(readFileSync(0, "utf8"));
  } catch {
    return {};
  }
}

const payload = readStdinJson();
const cwd = resolve(
  typeof payload.cwd === "string" && payload.cwd ? payload.cwd : process.argv[2] ?? process.cwd()
);
const sessionId =
  typeof payload.session_id === "string" && payload.session_id ? payload.session_id : process.argv[3] ?? "unknown-session";

function git(args) {
  return spawnSync("git", args, { encoding: "utf8", cwd, maxBuffer: 64 * 1024 * 1024 });
}

// --- parameterized ledger path (M7) ---
let ledgerRel = DEFAULT_LEDGER;
try {
  const config = JSON.parse(readFileSync(join(cwd, "agentwright.contract.json"), "utf8"));
  if (config && config.ledger && typeof config.ledger.path === "string" && config.ledger.path) {
    ledgerRel = config.ledger.path;
  }
} catch {
  // No contract file / unreadable → the default ledger path.
}
const ledgerPath = isAbsolute(ledgerRel) ? ledgerRel : join(cwd, ledgerRel);

// --- the start snapshot (whatever the SessionStart hook captured) ---
const snapshotPath = join(cwd, ".agentwright", "snapshots", `${sessionId}.json`);
let snapshot;
try {
  const snap = JSON.parse(readFileSync(snapshotPath, "utf8"));
  if (snap && Array.isArray(snap.porcelain)) {
    snapshot = {
      available: true,
      capturedAt: typeof snap.capturedAt === "string" ? snap.capturedAt : "",
      inGit: snap.inGit === true,
      repoRoot: typeof snap.repoRoot === "string" ? snap.repoRoot : null,
      porcelain: snap.porcelain.filter((line) => typeof line === "string")
    };
  } else {
    snapshot = { available: false, reason: "start snapshot file has no porcelain list (pre-S2 shape?)" };
  }
} catch {
  snapshot = { available: false, reason: `no start snapshot (SessionStart hook not installed?) — looked at ${snapshotPath}` };
}

// --- terminal state (same -uall capture as the start, M7) ---
const inGit = git(["rev-parse", "--git-dir"]).status === 0;
let repoRoot = null;
if (inGit) {
  const root = git(["rev-parse", "--show-toplevel"]);
  if (root.status === 0) repoRoot = root.stdout.trim();
}
const terminalPorcelain = inGit
  ? (git(["status", "--porcelain=v1", "--untracked-files=all"]).stdout ?? "").split(/\r?\n/).filter(Boolean)
  : [];

// --- done targets + phantom existence (Stop time — anti world-drift) ---
const doneTargets = [];
let badLedgerLines = 0;
if (existsSync(ledgerPath)) {
  for (const line of readFileSync(ledgerPath, "utf8").split(/\r?\n/)) {
    if (!line.trim()) continue;
    try {
      const row = JSON.parse(line);
      if (row && row.op === "done" && typeof row.target === "string") doneTargets.push(row.target);
    } catch {
      badLedgerLines += 1;
    }
  }
}
const phantom = [];
for (const target of doneTargets) {
  const abs = isAbsolute(target) ? target : join(cwd, target);
  let exists = false;
  try {
    exists = statSync(abs).isFile();
  } catch {}
  if (!exists) phantom.push({ target, reason: "file-not-found" });
}

const outDir = join(cwd, ".agentwright", "alignment");
mkdirSync(outDir, { recursive: true });
const out = {
  policy: POLICY,
  sessionId,
  cwd,
  capturedAt: new Date().toISOString(),
  snapshot,
  terminal: { inGit, repoRoot, porcelain: terminalPorcelain },
  doneTargets,
  badLedgerLines,
  phantom
};
writeFileSync(join(outDir, `${sessionId}.json`), `${JSON.stringify(out, null, 1)}\n`, "utf8");

const snapLabel = snapshot.available ? "ok" : `unavailable (${snapshot.reason})`;
console.log(
  `[agentwright alignment] snapshot=${snapLabel} terminal=${inGit ? `${terminalPorcelain.length} entries` : "no-git"} done=${doneTargets.length} phantom=${phantom.length} -> .agentwright/alignment/${sessionId}.json`
);

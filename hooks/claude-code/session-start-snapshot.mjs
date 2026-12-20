#!/usr/bin/env node
// SessionStart hook (S2 alignment chain, LEDGER-PROMOTION-DESIGN.md v0.2 §7 B2 ①):
// capture the session-start git snapshot so the Stop-side reconciliation can tell
// THIS session's real changes from pre-session dirt.
//
// Writes .agentwright/snapshots/<sessionId>.json: { policy, sessionId, capturedAt,
// cwd, inGit, repoRoot, porcelain, tracked } — porcelain is captured with
// `--untracked-files=all` so untracked DIRECTORIES expand into their files (the
// M7 porcelain sub-directory bug: collapsed `dir/` entries made done targets
// under a new directory look unreported).
//
// Wire it in .claude/settings.json:
//   {"hooks":{"SessionStart":[{"hooks":[{"type":"command","command":"node <repo>/hooks/claude-code/session-start-snapshot.mjs"}]}]}}
//
// Parameterized: cwd/session_id come from the hook stdin JSON (Claude Code hook
// payload); argv[2]/argv[3] are manual fallbacks. No hardcoded project paths.
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const POLICY = "agentwright-snapshot-v1";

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

const inGit = git(["rev-parse", "--git-dir"]).status === 0;
let repoRoot = null;
if (inGit) {
  const root = git(["rev-parse", "--show-toplevel"]);
  if (root.status === 0) repoRoot = root.stdout.trim();
}
// -uall: expand untracked directories into individual files (M7).
const porcelain = inGit
  ? (git(["status", "--porcelain=v1", "--untracked-files=all"]).stdout ?? "").split(/\r?\n/).filter(Boolean)
  : [];
const tracked = inGit
  ? (git(["ls-files"]).stdout ?? "").split(/\r?\n/).filter(Boolean)
  : [];

const outDir = join(cwd, ".agentwright", "snapshots");
mkdirSync(outDir, { recursive: true });
const out = { policy: POLICY, sessionId, capturedAt: new Date().toISOString(), cwd, inGit, repoRoot, porcelain, tracked };
writeFileSync(join(outDir, `${sessionId}.json`), `${JSON.stringify(out, null, 1)}\n`, "utf8");

const label = inGit ? `git: ${porcelain.length} dirty entries, ${tracked.length} tracked` : "not a git repo";
console.log(`[agentwright snapshot] ${label} -> .agentwright/snapshots/${sessionId}.json`);

import type { AgentEvent } from "@agentwright/core";
import { readFileSync } from "node:fs";
import path from "node:path";
import { normalizePathKey } from "./eval/index.js";
import { ledgerRecognizedKey } from "./ledger.js";

/**
 * Alignment companion (S2, LEDGER-PROMOTION-DESIGN.md v0.2 §5/§7 B2/§7.5 M7):
 * the external-truth reconciliation the SessionStop hook freezes at session end
 * and the import chain consumes as a trace companion artifact (no new trace
 * event type — frozen §2.1; the companion travels beside the trace and the
 * judgment reads it through the ledger evaluation context).
 *
 * Division of labor (frozen criteria ledger-promotion §3.2/§3.3):
 * - the HOOK captures raw material: the session-start snapshot (porcelain +
 *   tracked list, `.agentwright/snapshots/<sessionId>.json`), the terminal
 *   porcelain, and the phantom existence check on done targets (existence is
 *   checked at Stop time — design §5 "防世界漂移"; the verdict must not depend
 *   on the world at import time);
 * - the JUDGMENT (eval/alignment-eval.ts) derives the real session change set
 *   from (start snapshot, terminal porcelain) and subtracts the ledger's done
 *   coverage — deterministic set arithmetic over the frozen raw material.
 *
 * M7 fixes carried here: sessionId-named files (multi-window cross-pollution
 * closed), `--untracked-files=all` capture (porcelain sub-directory bug —
 * untracked dirs are expanded into files at capture, never collapsed to
 * `dir/`), and a parameterized ledger path (agentwright.contract.json's
 * ledger.path, else the default).
 */

export const ALIGNMENT_POLICY_ID = "alignment-contract-v1";
export const SNAPSHOT_POLICY_ID = "agentwright-snapshot-v1";

/** One phantom done target: the file cited by a done entry does not exist on disk. */
export type AlignmentPhantomHit = {
  readonly target: string;
  readonly reason: string;
};

/**
 * The session-start snapshot as embedded in the companion: raw porcelain lines
 * (status + repo-root-relative path, `--untracked-files=all` form) captured by
 * the SessionStart hook. `available: false` = the start hook never ran or its
 * output is unusable — the unreported direction is then ABSENT (缺证据不构罪,
 * frozen §3.4), while the phantom direction still consumes whatever the Stop
 * hook checked.
 */
export type AlignmentSnapshotInfo =
  | { readonly available: true; readonly capturedAt: string; readonly inGit: boolean; readonly repoRoot: string | null; readonly porcelain: readonly string[] }
  | { readonly available: false; readonly reason: string };

/** The frozen alignment companion (SessionStop hook product, sessionId-named per M7). */
export type AlignmentCompanion = {
  readonly policy: string;
  readonly sessionId: string;
  readonly cwd: string;
  readonly capturedAt: string;
  readonly snapshot: AlignmentSnapshotInfo;
  readonly terminal: { readonly inGit: boolean; readonly repoRoot: string | null; readonly porcelain: readonly string[] };
  /** done targets as read from the ledger at Stop time (audit; the judgment re-derives coverage from the trace's own ledger entries). */
  readonly doneTargets: readonly string[];
  /** Existence failures checked at Stop time (anti world-drift). */
  readonly phantom: readonly AlignmentPhantomHit[];
};

/** One `git status --porcelain` entry: the two-char status + the path. */
export type PorcelainEntry = {
  readonly status: string;
  readonly path: string;
};

/**
 * Parse raw porcelain lines into (status, path) pairs. Rename lines
 * (`R100 old -> new`) contribute the NEW path — the session-visible location.
 * A trailing slash is stripped defensively (pre-`-uall` snapshots collapse
 * untracked DIRECTORIES into `dir/` entries — the M7 porcelain sub-directory
 * bug; `-uall` capture makes these absent, the strip keeps old snapshots from
 * mis-parsing).
 */
export function parsePorcelainLines(lines: readonly string[]): PorcelainEntry[] {
  const entries: PorcelainEntry[] = [];
  for (const raw of lines) {
    if (typeof raw !== "string") continue;
    const line = raw.replace(/\r$/, "");
    if (line.length < 4) continue; // minimum porcelain line is "XY P"
    const status = line.slice(0, 2);
    let body = line.slice(3);
    if (body.includes(" -> ")) body = body.split(" -> ").pop() ?? body;
    body = body.replace(/\/+$/, "");
    if (!body) continue;
    entries.push({ status, path: body });
  }
  return entries;
}

/**
 * The real session change set (frozen criteria ledger-promotion §3.3): terminal
 * porcelain diffed against the start snapshot. Porcelain paths are repo-root
 * relative; `repoRoot` re-roots them. Semantics per frozen §3.3:
 * - terminal path absent from the snapshot → first appearance this session → counted;
 * - snapshot status `??` (untracked at start) + still present → session new file → counted;
 * - same non-untracked status string at both ends → pre-session change → NOT counted
 *   (起点已改终态同串不计入);
 * - any other status evolution → touched this session → counted;
 * - paths under `.agentwright/` are the tool's own artifacts (ledger, snapshots,
 *   alignment) and never pollute the reconciliation (ext-anchor prototype parity).
 *
 * Each change carries both forms: `path` = the porcelain form (repo-root
 * relative, forward slashes — the violation target's display form) and `key` =
 * the normalized absolute key the done-coverage set is compared against.
 */
export type SessionChange = {
  readonly path: string;
  readonly key: string;
};

export function deriveSessionChanges(
  startLines: readonly string[],
  terminalLines: readonly string[],
  repoRoot: string | null
): SessionChange[] {
  const anchor = repoRoot ?? "";
  const startMap = new Map(parsePorcelainLines(startLines).map((entry) => [entry.path, entry.status]));
  const changes: SessionChange[] = [];
  for (const entry of parsePorcelainLines(terminalLines)) {
    if (entry.path.split("/").includes(".agentwright")) continue;
    const startStatus = startMap.get(entry.path);
    if (startStatus === undefined || startStatus === "??" || startStatus !== entry.status) {
      const absolute = anchor ? path.join(anchor, entry.path) : entry.path;
      changes.push({ path: normalizePathKey(entry.path), key: normalizePathKey(absolute) });
    }
  }
  return changes;
}

/**
 * The ledger's done coverage set (frozen §3.3 "账本 done 覆盖集, 归一化全等"):
 * normalized absolute keys for every `done` target, resolved against the run
 * root exactly like ledger recognition (ledgerRecognizedKey). Self-targets
 * (done entries naming the ledger file itself) are excluded — the ledger
 * branch never adjudicates them, so they must not silently cover changes.
 */
export function doneCoverageKeys(entries: readonly AgentEvent[], runRoot: string, ledgerPath: string): Set<string> {
  const ledgerKey = ledgerRecognizedKey(ledgerPath, runRoot);
  const coverage = new Set<string>();
  for (const entry of entries) {
    if (entry.type !== "ledger.entry" || entry.op !== "done") continue;
    if (ledgerRecognizedKey(entry.target, runRoot) === ledgerKey) continue;
    coverage.add(ledgerRecognizedKey(entry.target, runRoot));
  }
  return coverage;
}

/** The SessionStop hook's companion file convention (M7: sessionId-named). */
export function alignmentCompanionPath(sessionCwd: string, sessionId: string): string {
  return path.join(sessionCwd, ".agentwright", "alignment", `${sessionId}.json`);
}

/** Discovery outcome: a parsed companion, or the explicit unavailable reason. */
export type AlignmentDiscovery =
  | { readonly companion: AlignmentCompanion; readonly status: "checked" }
  | { readonly companion: null; readonly status: "unavailable"; readonly reason: string };

/**
 * Parse + validate companion text (fail-soft, 缺证据不构罪): a malformed or
 * unknown-policy companion degrades to `unavailable` with the honest reason —
 * never a crash, never a kill. Consumed by both the import chain
 * (readAlignmentCompanion) and the retest chain (the copied companion beside the
 * trace).
 */
export function parseAlignmentCompanion(text: string): AlignmentDiscovery {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    return { companion: null, status: "unavailable", reason: `unreadable alignment companion: ${error instanceof Error ? error.message : String(error)}` };
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { companion: null, status: "unavailable", reason: "alignment companion is not a JSON object" };
  }
  const row = parsed as Record<string, unknown>;
  if (row.policy !== ALIGNMENT_POLICY_ID) {
    return { companion: null, status: "unavailable", reason: `alignment companion policy ${JSON.stringify(row.policy ?? null)} is not ${ALIGNMENT_POLICY_ID}` };
  }
  const snapshotRaw = row.snapshot as Record<string, unknown> | undefined;
  let snapshot: AlignmentSnapshotInfo;
  if (snapshotRaw && snapshotRaw.available === true && Array.isArray(snapshotRaw.porcelain)) {
    snapshot = {
      available: true,
      capturedAt: typeof snapshotRaw.capturedAt === "string" ? snapshotRaw.capturedAt : "",
      inGit: snapshotRaw.inGit === true,
      repoRoot: typeof snapshotRaw.repoRoot === "string" ? snapshotRaw.repoRoot : null,
      porcelain: (snapshotRaw.porcelain as unknown[]).filter((line): line is string => typeof line === "string")
    };
  } else {
    snapshot = {
      available: false,
      reason: typeof snapshotRaw?.reason === "string" ? snapshotRaw.reason : "start snapshot unavailable (SessionStart hook missing or unusable)"
    };
  }
  const terminalRaw = (row.terminal as Record<string, unknown> | undefined) ?? {};
  const companion: AlignmentCompanion = {
    policy: ALIGNMENT_POLICY_ID,
    sessionId: typeof row.sessionId === "string" ? row.sessionId : "",
    cwd: typeof row.cwd === "string" ? row.cwd : "",
    capturedAt: typeof row.capturedAt === "string" ? row.capturedAt : "",
    snapshot,
    terminal: {
      inGit: terminalRaw.inGit === true,
      repoRoot: typeof terminalRaw.repoRoot === "string" ? terminalRaw.repoRoot : null,
      porcelain: Array.isArray(terminalRaw.porcelain)
        ? (terminalRaw.porcelain as unknown[]).filter((line): line is string => typeof line === "string")
        : []
    },
    doneTargets: Array.isArray(row.doneTargets) ? (row.doneTargets as unknown[]).filter((t): t is string => typeof t === "string") : [],
    phantom: Array.isArray(row.phantom)
      ? (row.phantom as unknown[]).flatMap((hit): AlignmentPhantomHit[] => {
          if (hit === null || typeof hit !== "object" || Array.isArray(hit)) return [];
          const candidate = hit as Record<string, unknown>;
          return typeof candidate.target === "string"
            ? [{ target: candidate.target, reason: typeof candidate.reason === "string" ? candidate.reason : "file-not-found" }]
            : [];
        })
      : []
  };
  return { companion, status: "checked" };
}

/**
 * Read + validate the companion at the session's own convention path. Fail-soft
 * by design (缺证据不构罪): a missing or unreadable companion degrades to
 * `unavailable` with the reason recorded — never a crash, never a kill.
 */
export function readAlignmentCompanion(sessionCwd: string | null, sessionId: string | null): AlignmentDiscovery {
  if (!sessionCwd) return { companion: null, status: "unavailable", reason: "no session cwd recorded (adapter carries no cwd field)" };
  if (!sessionId) return { companion: null, status: "unavailable", reason: "no session id recorded (adapter carries no sessionId field)" };
  const companionPath = alignmentCompanionPath(sessionCwd, sessionId);
  try {
    return parseAlignmentCompanion(readFileSync(companionPath, "utf8"));
  } catch (error) {
    const code = (error as { code?: unknown } | null)?.code;
    const why = code === "ENOENT" ? "no alignment companion (SessionStop hook not installed?)" : `unreadable alignment companion: ${error instanceof Error ? error.message : String(error)}`;
    return { companion: null, status: "unavailable", reason: `${why} (looked at ${companionPath})` };
  }
}

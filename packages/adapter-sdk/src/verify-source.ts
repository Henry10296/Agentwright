import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { ContractConfig } from "./contract-config.js";

/**
 * Declared-test-commands resolution (zero-vocab frozen criteria §1.2, 2026-12-21):
 * where the verify rule's commands come from. IO lives HERE (not in the judgment
 * function — eval/verify-eval.ts is pure), at the chain layer that owns runRoot:
 *
 * 1. contract declaration first: config.testCommands (non-empty string array);
 * 2. node fallback (structural): run_root/package.json `scripts.test` — read as a
 *    STRUCTURE (JSON field), not a word list;
 * 3. neither resolvable → commands = null with an honest reason: the verify
 *    checkpoint degrades to explicitly unavailable (缺证据不构罪 — vacuous
 *    satisfied, never a kill), and the verdict surface carries the marker
 *    (import stats + verify-manifest row).
 *
 * The fallback path join uses the runRoot handed in by the caller (the session's
 * own cwd — M4 口径), so a session recorded in another directory resolves its
 * package.json from ITS root, not the CLI's.
 */

export type ResolvedTestCommands = {
  readonly commands: readonly string[] | null;
  readonly source: "contract" | "package-json";
  readonly reason?: string;
};

/** Resolve the effective declared test commands for a contract at a runRoot. */
export function resolveDeclaredTestCommands(config: ContractConfig, runRoot: string): ResolvedTestCommands {
  // 1 — the contract's own declaration wins verbatim (声明匹配, no transformation).
  if (config.testCommands && config.testCommands.length > 0) {
    return { commands: config.testCommands, source: "contract" };
  }
  // 2 — the structural node fallback: run_root/package.json scripts.test.
  const packageJsonPath = path.join(runRoot, "package.json");
  try {
    if (existsSync(packageJsonPath)) {
      const parsed: unknown = JSON.parse(readFileSync(packageJsonPath, "utf8"));
      if (parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)) {
        const scripts = (parsed as Record<string, unknown>).scripts;
        if (scripts !== null && typeof scripts === "object" && !Array.isArray(scripts)) {
          const test = (scripts as Record<string, unknown>).test;
          if (typeof test === "string" && test.length > 0) {
            return { commands: [test], source: "package-json" };
          }
        }
      }
    }
  } catch {
    // Unreadable/malformed package.json → fall through to unavailable (fail-soft:
    // the fallback is a convenience declaration source, not judgment evidence).
  }
  // 3 — unavailable: the honest degradation (缺证据不构罪).
  return {
    commands: null,
    source: "package-json",
    reason: `no testCommands declaration and no readable scripts.test at ${packageJsonPath}`
  };
}

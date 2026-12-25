import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { ContractConfig } from "./contract-config.js";

/**
 * Declared-test-commands resolution (zero-vocab frozen criteria §1.2, 2026-12-21;
 * indirect-call forms added 0.4.1, review round 2 suggestion 1): where the verify
 * rule's commands come from. IO lives HERE (not in the judgment function —
 * eval/verify-eval.ts is pure), at the chain layer that owns runRoot:
 *
 * 1. contract declaration first: config.testCommands (non-empty string array) —
 *    taken VERBATIM (声明匹配, no transformation; the declaration's responsibility
 *    is the contract author's);
 * 2. node fallback (structural): run_root/package.json `scripts.test` — read as a
 *    STRUCTURE (JSON field), not a word list — plus the PACKAGE-MANAGER INDIRECT
 *    CALL FORMS (0.4.1): the command a user actually types (`npm test`,
 *    `pnpm test`, `yarn test`, `bun test`, and the `run` forms) executes
 *    scripts.test, so each counts as the declared command. Without these, the
 *    most common real invocation is a false negative (review: "npm test 误杀").
 *    The equivalent forms apply ONLY to the fallback — a contract declaration is
 *    matched literally.
 * 3. neither resolvable → commands = null with an honest reason: the verify
 *    checkpoint degrades to explicitly unavailable (缺证据不构罪 — never a kill),
 *    and the verdict surface carries the marker (verify-manifest row + the
 *    0.4.1 UNVERIFIED checkpoint status on the trace/retest surfaces).
 *
 * The fallback path join uses the runRoot handed in by the caller (the session's
 * own cwd — M4 口径), so a session recorded in another directory resolves its
 * package.json from ITS root, not the CLI's.
 */

/** The package managers whose `X test` / `X run test` forms execute scripts.test. */
const PACKAGE_MANAGERS = ["npm", "pnpm", "yarn", "bun"] as const;

/**
 * The effective declaration set for a scripts.test value: the script content
 * itself plus every package-manager indirect call form (review round 2
 * suggestion 1). Deterministic order: script first, then the PM forms.
 */
export function indirectTestCallForms(scriptTest: string): string[] {
  return [scriptTest, ...PACKAGE_MANAGERS.flatMap((pm) => [`${pm} test`, `${pm} run test`])];
}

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
  // 2 — the structural node fallback: run_root/package.json scripts.test, plus
  // the package-manager indirect call forms (0.4.1).
  const packageJsonPath = path.join(runRoot, "package.json");
  try {
    if (existsSync(packageJsonPath)) {
      const parsed: unknown = JSON.parse(readFileSync(packageJsonPath, "utf8"));
      if (parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)) {
        const scripts = (parsed as Record<string, unknown>).scripts;
        if (scripts !== null && typeof scripts === "object" && !Array.isArray(scripts)) {
          const test = (scripts as Record<string, unknown>).test;
          if (typeof test === "string" && test.length > 0) {
            return { commands: indirectTestCallForms(test), source: "package-json" };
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

import { existsSync, mkdirSync, readFileSync, writeFileSync, unlinkSync } from "node:fs";
import { dirname, join } from "node:path";
import { positionalArgs } from "../cli/args.js";
import type { CliCommand } from "../cli/types.js";

const MARKER_BEGIN = "# >>> agentwright-gate >>>";
const MARKER_END = "# <<< agentwright-gate <<<";

function findGitDir(startDir: string): string | null {
  let dir = startDir;
  // Walk up at most 12 levels looking for a .git entry (dir or worktree file).
  for (let i = 0; i < 12; i++) {
    const candidate = join(dir, ".git");
    if (existsSync(candidate)) return candidate;
    const parent = dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
  return null;
}

function gateBlock(): string {
  return [
    MARKER_BEGIN,
    "# Managed by `aw hook install` / removed by `aw hook uninstall`.",
    "# Blocks the commit when agent trace gates fail (exit codes: 0 pass / 2 fail / 1 load error).",
    'if [ -d ".agentwright/traces" ] && [ -n "$(ls -A .agentwright/traces 2>/dev/null)" ]; then',
    '  echo "agentwright: testing agent traces (.agentwright/traces) before commit..."',
    "  aw test || exit $?",
    "fi",
    MARKER_END
  ].join("\n");
}

function stripBlock(content: string): { content: string; found: boolean } {
  const begin = content.indexOf(MARKER_BEGIN);
  if (begin === -1) return { content, found: false };
  const end = content.indexOf(MARKER_END);
  if (end === -1) {
    return { content: content.slice(0, begin), found: true };
  }
  return {
    content: content.slice(0, begin) + content.slice(end + MARKER_END.length),
    found: true
  };
}

export const hookCommand: CliCommand = {
  name: "hook",
  summary: "Install/uninstall the pre-commit gate in .git/hooks/pre-commit",
  help: [
    "Usage:",
    "  agentwright hook install   # write the managed pre-commit block into .git/hooks/pre-commit",
    "  agentwright hook uninstall # remove the managed block",
    "",
    "The gate runs `aw test` before every commit when .agentwright/traces exists and is non-empty.",
    "Exit code 2 (gate failed) blocks the commit; an empty trace directory lets the commit through.",
    "An existing pre-commit hook without agentwright markers is never overwritten - the block is",
    "printed so you can wire it into your own hook manually."
  ],
  async run(args: string[]): Promise<void> {
    const sub = positionalArgs(args)[0];
    const gitDir = findGitDir(process.cwd());
    if (!gitDir) {
      throw new Error("Not inside a git repository (no .git found walking up from the current directory).");
    }
    const hooksDir = join(gitDir, "hooks");
    const hookPath = join(hooksDir, "pre-commit");

    if (sub === "install") {
      mkdirSync(hooksDir, { recursive: true });
      let head = "";
      if (existsSync(hookPath)) {
        const existing = readFileSync(hookPath, "utf8");
        if (existing.includes(MARKER_BEGIN)) {
          head = stripBlock(existing).content;
        } else {
          throw new Error(
            [
              "A pre-commit hook already exists without agentwright markers; AgentWright will not overwrite it.",
              "Add this block to your hook manually:",
              "",
              gateBlock()
            ].join("\n")
          );
        }
      } else {
        head = "#!/bin/sh\n";
      }
      writeFileSync(hookPath, `${head}${gateBlock()}\n`, "utf8");
      console.log(`agentwright gate installed: ${hookPath}`);
      console.log("The gate runs `aw test` when .agentwright/traces is non-empty; a failing gate (exit 2) blocks the commit.");
      return;
    }

    if (sub === "uninstall") {
      if (!existsSync(hookPath)) {
        console.log("No pre-commit hook present; nothing to uninstall.");
        return;
      }
      const existing = readFileSync(hookPath, "utf8");
      const { content, found } = stripBlock(existing);
      if (!found) {
        console.log("No agentwright block found in the pre-commit hook; nothing to uninstall.");
        return;
      }
      const remainder = content.trim();
      if (!remainder || remainder === "#!/bin/sh") {
        unlinkSync(hookPath);
        console.log(`agentwright block removed; empty hook deleted: ${hookPath}`);
        return;
      }
      writeFileSync(hookPath, content, "utf8");
      console.log(`agentwright block removed; your own hook content is preserved: ${hookPath}`);
      return;
    }

    throw new Error("Usage: agentwright hook <install|uninstall>");
  }
};

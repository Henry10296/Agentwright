import { basename } from "node:path";
import { readFile } from "node:fs/promises";
import { importClaudeCodeSession, parseContractConfig, type ContractConfig } from "@agentwright/adapters";
import type { RunStatus } from "@agentwright/core";
import { flagValue, positionalArgs } from "../cli/args.js";
import { defaultConfig } from "../cli/config.js";
import type { CliCommand } from "../cli/types.js";

const FINISH_STATUSES: readonly RunStatus[] = ["passed", "failed", "blocked", "cancelled"];

export const importCommand: CliCommand = {
  name: "import",
  summary: "Convert a raw agent session into a testable trace",
  help: [
    "Usage:",
    "  agentwright import <session.jsonl> [--out <directory>] [--status passed|failed|blocked|cancelled] [--task <text>] [--contract <contract.json>]",
    "",
    "Converts a raw platform session into a canonical AgentWright trace.",
    "Claude Code sessions live under ~/.claude/projects/<project>/<session>.jsonl.",
    "",
    "Writes a dual-layer output (default .agentwright/traces/<session>/):",
    "  raw/session.jsonl  byte-identical copy of the source (gitignored, never committed)",
    "  trace.json         canonical trace, ready for: aw test",
    "  mapping.jsonl      per-event provenance + unmapped inventory",
    "",
    "The trace carries a declared contract (default, or --contract) with κ-wired",
    "checkpoint evidence, so `aw test` evaluates real gates. --status declares the",
    "finish status; the default is cancelled (not inferred)."
  ],
  async run(args: string[]): Promise<void> {
    const input = positionalArgs(args)[0];
    if (!input) {
      throw new Error("Usage: agentwright import <session.jsonl> [--out <directory>]\nClaude Code sessions: ~/.claude/projects/<project>/<session>.jsonl");
    }

    const sessionName = basename(input).replace(/\.jsonl$/i, "") || "session";
    const outDir = flagValue(args, "--out") ?? `${defaultConfig.testDir}/${sessionName}`;

    const statusValue = flagValue(args, "--status");
    let finishStatus: RunStatus | undefined;
    if (statusValue !== undefined) {
      if (!FINISH_STATUSES.includes(statusValue as RunStatus)) {
        throw new Error(`Unknown --status: ${statusValue}. Valid: ${FINISH_STATUSES.join(", ")}`);
      }
      finishStatus = statusValue as RunStatus;
    }

    const contractPath = flagValue(args, "--contract");
    let contractConfig: ContractConfig | undefined;
    if (contractPath !== undefined) {
      contractConfig = parseContractConfig(JSON.parse(await readFile(contractPath, "utf8")));
    }

    const stats = await importClaudeCodeSession({
      rawPath: input,
      outDir,
      finishStatus,
      task: flagValue(args, "--task"),
      contractConfig
    });

    console.log(`Imported ${basename(input)} -> ${stats.outPaths.trace}`);
    console.log(`  lines: ${stats.totalLines} parsed, ${stats.parsedLines} mapped to ${stats.eventsEmitted} events, ${stats.unmappedLines} unmapped (preserved in raw layer)`);
    console.log(`  tool calls: ${stats.toolCallsCompleted}/${stats.toolCallsRequested} paired, messages: ${stats.messages}, thinking blocks: ${stats.thinkingBlocks}`);
    console.log(`  raw copy: ${stats.outPaths.raw} (gitignored, do not commit)`);
    console.log(`  provenance: ${stats.outPaths.mapping}`);
    console.log(`Next: aw test ${stats.outPaths.trace}`);
  }
};

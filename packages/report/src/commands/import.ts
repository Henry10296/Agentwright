import { basename } from "node:path";
import { readFile } from "node:fs/promises";
import {
  importClaudeCodeSession,
  importCodexSession,
  detectAdapterFor,
  listAdapters,
  type ContractConfig
} from "@agentwright/adapters";
import type { RunStatus } from "@agentwright/core";
import { flagValue, positionalArgs } from "../cli/args.js";
import { defaultConfig, loadContractConfig } from "../cli/config.js";
import type { CliCommand } from "../cli/types.js";

const FINISH_STATUSES: readonly RunStatus[] = ["passed", "failed", "blocked", "cancelled"];

/**
 * Legacy CLI wrapper: delegates to the adapter-sdk registry. Same semantics as
 * the pre-SDK detector: .zst / payload / ordinal -> codex, sessionId / uuid /
 * parentUuid -> claude-code; identical fail-loud messages via the registry.
 */
export function detectAdapter(rawPath: string, firstLine: string): "claude-code" | "codex" {
  return detectAdapterFor(rawPath, firstLine).name as "claude-code" | "codex";
}

/** Read the first non-empty line of a text (non-.zst) session file. */
async function firstNonEmptyLine(rawPath: string): Promise<string> {
  const content = await readFile(rawPath, "utf8");
  for (const line of content.split("\n")) {
    if (line.trim()) return line;
  }
  return "";
}

export const importCommand: CliCommand = {
  name: "import",
  summary: "Convert a raw agent session into a testable trace",
  help: [
    "Usage:",
    "  agentwright import <session> [--adapter auto|claude-code|codex] [--out <directory>] [--status passed|failed|blocked|cancelled] [--task <text>] [--contract <contract.json>]",
    "",
    "Converts a raw platform session into a canonical AgentWright trace.",
    "Claude Code sessions live under ~/.claude/projects/<project>/<session>.jsonl;",
    "Codex rollouts live under ~/.codex/sessions/... (.jsonl or .jsonl.zst).",
    "--adapter defaults to auto: the file signature decides which converter runs.",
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

    const sessionName = basename(input).replace(/\.(jsonl|zst)$/i, "").replace(/\.jsonl$/i, "") || "session";
    const outDir = flagValue(args, "--out") ?? `${defaultConfig.testDir}/${sessionName}`;

    const adapterValue = flagValue(args, "--adapter") ?? "auto";
    if (!["auto", ...listAdapters()].includes(adapterValue)) {
      throw new Error(`Unknown --adapter: ${adapterValue}. Valid: auto, ${listAdapters().join(", ")}`);
    }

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
      contractConfig = await loadContractConfig(contractPath);
    }

    const adapter =
      adapterValue === "auto"
        ? detectAdapter(input, await firstNonEmptyLine(input))
        : (adapterValue as "claude-code" | "codex");

    const shared = {
      rawPath: input,
      outDir,
      finishStatus,
      task: flagValue(args, "--task"),
      contractConfig
    };
    const stats = adapter === "codex" ? await importCodexSession(shared) : await importClaudeCodeSession(shared);

    console.log(`Imported ${basename(input)} -> ${stats.outPaths.trace} (adapter: ${adapter})`);
    const blocksLabel = adapter === "codex" ? "reasoning blocks" : "thinking blocks";
    const blocksCount = "reasoningBlocks" in stats ? stats.reasoningBlocks : stats.thinkingBlocks;
    console.log(`  lines: ${stats.totalLines} parsed, ${stats.parsedLines} mapped to ${stats.eventsEmitted} events, ${stats.unmappedLines} unmapped (preserved in raw layer)`);
    console.log(`  tool calls: ${stats.toolCallsCompleted}/${stats.toolCallsRequested} paired, messages: ${stats.messages}, ${blocksLabel}: ${blocksCount}`);
    console.log(`  raw copy: ${stats.outPaths.raw} (gitignored, do not commit)`);
    console.log(`  provenance: ${stats.outPaths.mapping}`);
    if (stats.degradationWarning) {
      console.warn(`  WARNING: ${stats.degradationWarning}`);
    }
    console.log(`Next: aw test ${stats.outPaths.trace}`);
  }
};

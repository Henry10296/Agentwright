import { basename } from "node:path";
import { readFile } from "node:fs/promises";
import {
  importClaudeCodeSession,
  importCodexSession,
  type ContractConfig
} from "@agentwright/adapters";
import type { RunStatus } from "@agentwright/core";
import { flagValue, positionalArgs } from "../cli/args.js";
import { defaultConfig, loadContractConfig } from "../cli/config.js";
import type { CliCommand } from "../cli/types.js";

const FINISH_STATUSES: readonly RunStatus[] = ["passed", "failed", "blocked", "cancelled"];

/**
 * Detect which adapter should convert a raw session file. Codex rollouts are
 * dual-layer records ({timestamp, ordinal, type, payload}, ordinal strictly
 * monotonic); Claude Code session lines carry sessionId/uuid on nearly every
 * record. A .zst input is Codex (Claude Code sessions are never compressed).
 */
export function detectAdapter(rawPath: string, firstLine: string): "claude-code" | "codex" {
  if (/\.zst$/i.test(rawPath)) return "codex";
  let rec: Record<string, unknown> | null = null;
  try {
    rec = JSON.parse(firstLine) as Record<string, unknown>;
  } catch {
    throw new Error(
      `Cannot detect the adapter for ${rawPath}: first line is not JSON. Pass --adapter claude-code|codex explicitly.`
    );
  }
  if ("payload" in rec || "ordinal" in rec) return "codex";
  if ("sessionId" in rec || "uuid" in rec || "parentUuid" in rec) return "claude-code";
  throw new Error(
    `Cannot detect the adapter for ${rawPath} from its first line. Pass --adapter claude-code|codex explicitly.`
  );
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
    if (!["auto", "claude-code", "codex"].includes(adapterValue)) {
      throw new Error(`Unknown --adapter: ${adapterValue}. Valid: auto, claude-code, codex`);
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

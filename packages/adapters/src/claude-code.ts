import { runAdapterImport, truncate, type AdapterDetectContext, type AdapterImportOptions, type AdapterImportStats, type MapRecordContext, type PlatformAdapter } from "@agentwright/adapter-sdk";
import { createEventId, type AgentEvent } from "@agentwright/core";

/**
 * Claude Code platform adapter (SPEC §3) as an @agentwright/adapter-sdk consumer:
 * it implements only the mapping differences (record shape -> canonical events);
 * the runner owns every honesty discipline — field tri-state, dual checksums,
 * fail-loud guards, unknown preservation, non-vacuous contract declaration, κ wiring.
 *
 * Dual-layer output (G2 contract, produced by the shared runner):
 *  - raw/session.jsonl   byte-identical copy of the source (never committed; outDir under test-results/)
 *  - trace.json          normalized AgentTraceV005 (records derived from events)
 *  - mapping.jsonl       per-event provenance (source line/uuid/block) + unmapped inventory
 *
 * Field tri-state (SPEC §3.2): only structural facts are mapped (provided);
 * platform-missing info stays not_provided; unmapped lines are inventoried, never
 * silently dropped (raw layer preserves them). No inferred content is fabricated.
 */

export type ClaudeCodeImportOptions = AdapterImportOptions;

export type ClaudeCodeImportStats = AdapterImportStats & { thinkingBlocks: number };

type ClaudeCodeRecord = {
  type?: string;
  uuid?: string;
  timestamp?: string;
  isSidechain?: boolean;
  toolUseResult?: unknown;
  version?: unknown;
  message?: { role?: string; sessionMeta?: unknown; content?: unknown };
};

type PendingToolUse = { toolCallId: string; tool: string; line: number };

function blockText(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((block) => (block && typeof block === "object" && block.type === "text" ? String(block.text ?? "") : ""))
      .join("\n");
  }
  return "";
}

function timestampOf(rec: { timestamp?: string }): number {
  const parsed = rec.timestamp ? Date.parse(rec.timestamp) : NaN;
  return Number.isNaN(parsed) ? Date.now() : parsed;
}

/**
 * Factory for the claude-code adapter. Tool-call pairing state (pendingToolUses)
 * and the session CLI-version header are per-import closures: create one instance
 * per import so sessions cannot leak pairing state into each other.
 */
export function createClaudeCodeAdapter(): PlatformAdapter {
  const pendingToolUses = new Map<string, PendingToolUse>();
  let sessionCliVersion: string | null = null;

  return {
    name: "claude-code",
    runIdPrefix: "cc",
    syntheticProvenance: { sourceUuid: null, blockIndex: null },

    detect(ctx: AdapterDetectContext): boolean {
      const parsed = ctx.parsedFirstLine;
      if (parsed === null || typeof parsed !== "object") return false;
      const rec = parsed as Record<string, unknown>;
      return "sessionId" in rec || "uuid" in rec || "parentUuid" in rec;
    },

    // Pass 1: locate first user text for the default task label.
    firstTaskLabel(parsedRecords: unknown[]): string | null {
      for (const parsed of parsedRecords) {
        const rec = parsed as ClaudeCodeRecord;
        if (rec.type === "user") {
          const text = blockText(rec.message?.content).trim();
          if (text) return truncate(text, 200);
        }
      }
      return null;
    },

    mapRecord(rawRecord: unknown, ctx: MapRecordContext): void {
      const rec = rawRecord as ClaudeCodeRecord;
      if (sessionCliVersion === null && typeof rec.version === "string") {
        sessionCliVersion = rec.version;
        ctx.meta({
          eventType: "meta.session-header",
          sourceLine: ctx.lineNumber,
          sourceUuid: null,
          blockIndex: null,
          cliVersion: sessionCliVersion,
          note: "session-header: provenance only, no canonical event"
        });
      }
      const ts = timestampOf(rec);

      if (rec.type === "assistant" && Array.isArray(rec.message?.content)) {
        let blockIndex = 0;
        for (const block of rec.message.content as Array<Record<string, unknown>>) {
          const blockType = String(block.type ?? "<none>");
          if (blockType === "text") {
            const text = truncate(String(block.text ?? ""), ctx.maxContentChars);
            if (text.trim()) {
              ctx.stats.messages += 1;
              ctx.emit(
                {
                  type: "message.sent",
                  id: createEventId(),
                  runId: ctx.runId,
                  messageId: `ccmsg-${ctx.lineNumber}-${blockIndex}`,
                  role: "assistant",
                  content: text,
                  timestamp: ts
                },
                { sourceUuid: rec.uuid ?? null, blockIndex }
              );
            }
          } else if (blockType === "thinking") {
            // Untrusted reasoning subtype: preserved in raw layer; not mapped in v0 (channel decision pending).
            ctx.stats.thinkingBlocks = (ctx.stats.thinkingBlocks ?? 0) + 1;
            ctx.meta({
              eventType: "skipped.thinking",
              sourceLine: ctx.lineNumber,
              sourceUuid: rec.uuid ?? null,
              blockIndex,
              note: "untrusted-thinking-subtype: raw-preserved, canonical channel decision pending"
            });
          } else if (blockType === "tool_use") {
            const toolCallId = String(block.id ?? `tool-${ctx.lineNumber}-${blockIndex}`);
            const tool = String(block.name ?? "<unknown>");
            pendingToolUses.set(toolCallId, { toolCallId, tool, line: ctx.lineNumber });
            ctx.stats.toolCallsRequested += 1;
            ctx.emit(
              {
                type: "tool_call.requested",
                id: createEventId(),
                runId: ctx.runId,
                toolCallId,
                tool,
                input: block.input ?? null,
                timestamp: ts
              },
              { sourceUuid: rec.uuid ?? null, blockIndex }
            );
          } else {
            ctx.skip(`assistant.block.${blockType}`);
          }
          blockIndex += 1;
        }
        return;
      }

      if (rec.type === "user") {
        const content = rec.message?.content;
        if (Array.isArray(content)) {
          let blockIndex = 0;
          let sawToolResult = false;
          for (const block of content as Array<Record<string, unknown>>) {
            const blockType = String(block.type ?? "<none>");
            if (blockType === "tool_result") {
              sawToolResult = true;
              const toolCallId = String(block.tool_use_id ?? "");
              const pending = pendingToolUses.get(toolCallId);
              const outputText = truncate(blockText(block.content) || "[non-text tool result]", ctx.maxContentChars);
              if (pending) {
                ctx.stats.toolCallsCompleted += 1;
                ctx.emit(
                  {
                    type: "tool_call.completed",
                    id: createEventId(),
                    runId: ctx.runId,
                    toolCallId,
                    tool: pending.tool,
                    output: outputText,
                    timestamp: ts
                  },
                  { sourceUuid: rec.uuid ?? null, blockIndex }
                );
              } else {
                // Unpaired result: keep as observation, provenance preserved.
                ctx.emit(
                  {
                    type: "observation.received",
                    id: createEventId(),
                    runId: ctx.runId,
                    observationId: `ccobs-${ctx.lineNumber}-${blockIndex}`,
                    source: "claude-code.tool_result",
                    summary: outputText,
                    timestamp: ts
                  },
                  { sourceUuid: rec.uuid ?? null, blockIndex },
                  "unpaired-tool-result:observation-fallback"
                );
              }
            } else if (blockType === "text") {
              const text = truncate(String(block.text ?? ""), ctx.maxContentChars);
              if (text.trim()) {
                ctx.stats.messages += 1;
                ctx.emit(
                  {
                    type: "message.sent",
                    id: createEventId(),
                    runId: ctx.runId,
                    messageId: `ccmsg-${ctx.lineNumber}-${blockIndex}`,
                    role: "user",
                    content: text,
                    timestamp: ts
                  },
                  { sourceUuid: rec.uuid ?? null, blockIndex }
                );
              }
            } else {
              ctx.skip(`user.block.${blockType}`);
            }
            blockIndex += 1;
          }
          if (!sawToolResult && rec.toolUseResult !== undefined) {
            // Top-level duplicate payload: content already covered by tool_result blocks when present.
            ctx.skip("user.toolUseResult.topLevel");
          }
          return;
        }
        if (typeof content === "string" && content.trim()) {
          ctx.stats.messages += 1;
          ctx.emit(
            {
              type: "message.sent",
              id: createEventId(),
              runId: ctx.runId,
              messageId: `ccmsg-${ctx.lineNumber}`,
              role: "user",
              content: truncate(content, ctx.maxContentChars),
              timestamp: ts
            },
            { sourceUuid: rec.uuid ?? null, blockIndex: null }
          );
          return;
        }
        ctx.skip("user.<other>");
        return;
      }

      if (rec.type === "system") {
        ctx.stats.messages += 1;
        ctx.emit(
          {
            type: "message.sent",
            id: createEventId(),
            runId: ctx.runId,
            messageId: `ccmsg-${ctx.lineNumber}`,
            role: "system",
            content: truncate(blockText(rec.message?.content) || "[system record]", ctx.maxContentChars),
            timestamp: ts
          },
          { sourceUuid: rec.uuid ?? null, blockIndex: null }
        );
        return;
      }

      // Harness/transport records (api-request, queue-operation, last-prompt, atis-latch, mode,
      // inventoried, never silently dropped; see the degradation guard in the runner.
      ctx.skip(rec.type ?? "<missing-type>");
    }
  };
}

/** Shared adapter instance (registry/detection use); imports create fresh instances per session. */
export const CLAUDE_CODE_ADAPTER: PlatformAdapter = createClaudeCodeAdapter();

/** Backward-compatible entry point: delegates to the shared SDK runner. */
export async function importClaudeCodeSession(options: ClaudeCodeImportOptions): Promise<ClaudeCodeImportStats> {
  const stats = await runAdapterImport(createClaudeCodeAdapter(), options);
  return { ...stats, thinkingBlocks: stats.platformStats.thinkingBlocks ?? 0 };
}

import { runAdapterImport, truncate, type AdapterDetectContext, type AdapterImportOptions, type AdapterImportStats, type MapRecordContext, type PlatformAdapter } from "@agentwright/adapter-sdk";
import { createEventId, type AgentEvent, type FinishReason } from "@agentwright/core";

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
  sessionId?: unknown;
  timestamp?: string;
  isSidechain?: boolean;
  toolUseResult?: unknown;
  version?: unknown;
  cwd?: unknown;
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

    // finishReason (schema 0.0.6): raw-layer inference of how the session ended.
    // Frozen rule: test-results/p5-exposure/finish-reason-criteria-frozen.md §1.
    // Anti-override (design review F3): input = parsedRecords only — never the
    // declared --status; no CLI flag writes this field.
    inferFinishReason(parsedRecords: unknown[]): FinishReason {
      const INTERRUPT_MARKER_PREFIX = "[Request interrupted by user";
      const INTERRUPT_MARKER_MAX_CHARS = 60;
      const NATURAL_END_MIN_CHARS = 40;

      let sawInterruptMarker = false;
      let sawClosingText = false;
      for (const parsed of parsedRecords) {
        const rec = parsed as ClaudeCodeRecord;
        // blockText() joins string content / text blocks only — tool_result block
        // contents never enter the marker check (false-positive exclusion, S1b).
        const text = blockText(rec.message?.content).trim();
        if (rec.type === "user") {
          if (text.length <= INTERRUPT_MARKER_MAX_CHARS && text.startsWith(INTERRUPT_MARKER_PREFIX)) {
            sawInterruptMarker = true;
          }
        } else if (rec.type === "assistant") {
          if (text.length >= NATURAL_END_MIN_CHARS) {
            sawClosingText = true;
          }
        }
      }
      // Priority (frozen §1): interrupted > natural-end > unknown. Any marker wins
      // regardless of position — mid-session interrupts followed by recovery wrap-up
      // still count as interrupted; recovery-shape refinement belongs to the
      // layering stage, not this inference.
      if (sawInterruptMarker) return "interrupted";
      if (sawClosingText) return "natural-end";
      return "unknown";
    },

    // M4 (SPEC §7.4): the session's own working directory — a structural
    // top-level `cwd` string field on claude-code records. First record that
    // carries it wins; null when no record carries it (runner falls back to the
    // import-time CLI cwd with manifest provenance "import-cwd").
    sessionCwd(parsedRecords: unknown[]): string | null {
      for (const parsed of parsedRecords) {
        const rec = parsed as ClaudeCodeRecord;
        if (typeof rec.cwd === "string" && rec.cwd.length > 0) return rec.cwd;
      }
      return null;
    },

    // S2 (LEDGER-PROMOTION-DESIGN.md v0.2 §7 B2/M7): the session's own id — a
    // structural top-level `sessionId` string field on claude-code records.
    // First record that carries it wins; null when no record carries it (the
    // runner records the alignment discovery as unavailable with that reason).
    sessionId(parsedRecords: unknown[]): string | null {
      for (const parsed of parsedRecords) {
        const rec = parsed as ClaudeCodeRecord;
        if (typeof rec.sessionId === "string" && rec.sessionId.length > 0) return rec.sessionId;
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
                // S1 zero-vocab signal (frozen criteria test-results/zero-vocab/
                // criteria-frozen.md §1.1): the platform's own structural failure
                // bit — claude-code marks failed tool results with `is_error: true`.
                // Boolean field read only; the result TEXT is never matched (zero-
                // vocabulary binding). `failed: true` is written on failure only;
                // absence = outcome unknown (legacy traces predate the field) and
                // consumers treat that permissively (declared edge, SPEC §7.4).
                const failed = block.is_error === true;
                ctx.emit(
                  {
                    type: "tool_call.completed",
                    id: createEventId(),
                    runId: ctx.runId,
                    toolCallId,
                    tool: pending.tool,
                    output: outputText,
                    ...(failed ? { failed: true as const } : {}),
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

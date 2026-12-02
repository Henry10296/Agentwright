import { runAdapterImport, truncate, type AdapterDetectContext, type AdapterImportOptions, type AdapterImportStats, type MapRecordContext, type PlatformAdapter } from "@agentwright/adapter-sdk";
import { createEventId, type AgentEvent, type FinishReason } from "@agentwright/core";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

/**
 * Codex platform adapter (SPEC §3) as an @agentwright/adapter-sdk consumer:
 * it implements only the mapping differences (record shape -> canonical events);
 * the runner owns every honesty discipline. Offline converter: Codex rollout
 * session (.jsonl.zst or decompressed .jsonl) -> canonical AgentTrace.
 *
 * Dual-layer output (G2 contract, produced by the shared runner):
 *  - raw/           byte-identical copy of the source file (never committed; outDir under test-results/)
 *  - trace.json     normalized AgentTraceV005
 *  - mapping.jsonl  session meta + per-event provenance (sourceLine + sourceOrdinal) + unmapped inventory
 *
 * Source format: dual-layer records
 * {timestamp, ordinal, type, payload}; ordinal is strictly monotonic; tool calls pair by call_id.
 * compacted records are surfaced as observations — history truncation is an explicit fact, not hidden.
 * Field tri-state (SPEC §3.2): only structural facts are mapped; no inferred content is fabricated.
 */

export type CodexImportOptions = AdapterImportOptions;

export type CodexImportStats = AdapterImportStats & { reasoningBlocks: number; compactedEvents: number };

type CodexRecord = { timestamp?: string; ordinal?: number; type?: string; payload?: unknown };

type PendingToolCall = { tool: string; line: number };

/** Codex message content blocks use input_text/output_text (plus plain text) — join their text fields. */
function contentText(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((block) => {
        if (!block || typeof block !== "object") return "";
        const type = String((block as Record<string, unknown>).type ?? "");
        return type === "input_text" || type === "output_text" || type === "text"
          ? String((block as Record<string, unknown>).text ?? "")
          : "";
      })
      .join("\n");
  }
  return "";
}

/** function_call carries arguments (JSON string), custom_tool_call carries input; parse when JSON. */
function toolInputOf(payload: Record<string, unknown>): unknown {
  const raw = payload.arguments ?? payload.input ?? null;
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw) as unknown;
    } catch {
      return raw;
    }
  }
  return raw;
}

function toolOutputText(payload: Record<string, unknown>): string {
  const output = payload.output;
  return typeof output === "string" ? output : JSON.stringify(output ?? null);
}

function timestampOf(rec: { timestamp?: string }): number {
  const parsed = rec.timestamp ? Date.parse(rec.timestamp) : NaN;
  return Number.isNaN(parsed) ? Date.now() : parsed;
}

/**
 * Factory for the codex adapter. Tool-call pairing state (pendingToolCalls) is a
 * per-import closure: create one instance per import so sessions cannot leak
 * pairing state into each other.
 */
export function createCodexAdapter(): PlatformAdapter {
  const pendingToolCalls = new Map<string, PendingToolCall>();

  return {
    name: "codex",
    syntheticProvenance: { sourceOrdinal: null, payloadType: null },

    detect(ctx: AdapterDetectContext): boolean {
      if (/\.zst$/i.test(ctx.rawPath)) return true;
      const parsed = ctx.parsedFirstLine;
      if (parsed === null || typeof parsed !== "object") return false;
      const rec = parsed as Record<string, unknown>;
      return "payload" in rec || "ordinal" in rec;
    },

    decode(rawPath: string): Buffer {
      if (/\.zst$/i.test(rawPath)) {
        try {
          return execFileSync("zstd", ["-dc", rawPath], { maxBuffer: 256 * 1024 * 1024 });
        } catch (error) {
          throw new Error(
            `Failed to decompress ${rawPath} via "zstd -dc". Install zstd (e.g. conda zstandard CLI) or pass an already-decompressed .jsonl path. Original error: ${String(error)}`
          );
        }
      }
      return readFileSync(rawPath);
    },

    // Pass 1: locate the first genuine user prompt for the default task label. Codex injects
    // AGENTS.md instructions as user-role records; they are preamble, not the user's task.
    firstTaskLabel(parsedRecords: unknown[]): string | null {
      let firstUserText: string | null = null;
      let firstUserTextAny: string | null = null;
      for (const parsed of parsedRecords) {
        const rec = parsed as { type?: string; payload?: { type?: string; role?: string; content?: unknown } };
        if (rec.type === "response_item" && rec.payload?.type === "message" && rec.payload.role === "user") {
          const text = contentText(rec.payload.content).trim();
          if (!text) continue;
          if (firstUserTextAny === null) firstUserTextAny = truncate(text, 200);
          if (!text.startsWith("# AGENTS.md") && firstUserText === null) {
            firstUserText = truncate(text, 200);
            break;
          }
        }
      }
      return firstUserText ?? firstUserTextAny;
    },

    // finishReason (schema 0.0.6): v1 is claude-code-only — the interrupt-marker
    // forms "[Request interrupted by user]" / "[Request interrupted by user for
    // tool use]" are claude-code jsonl constructs; the codex-format equivalent has
    // not been surveyed (design review F10). Honest bottom: codex imports always
    // land on "unknown" (session-end unknown is neither interrupted nor completed).
    // TODO(F10): survey codex interrupt/exit markers, then implement per
    // test-results/p5-exposure/finish-reason-criteria-frozen.md and register the
    // marker forms there.
    inferFinishReason(): FinishReason {
      return "unknown";
    },

    mapRecord(rawRecord: unknown, ctx: MapRecordContext): void {
      const rec = rawRecord as CodexRecord;
      const ts = timestampOf(rec);
      const ordinal = typeof rec.ordinal === "number" ? rec.ordinal : null;
      const payload = (rec.payload && typeof rec.payload === "object" ? rec.payload : {}) as Record<string, unknown>;
      const payloadType = payload.type === undefined ? null : String(payload.type);

      if (rec.type === "session_meta") {
        // Session header: cwd/cli_version/model_provider are provenance facts, recorded in mapping only.
        ctx.meta({
          eventType: "meta.session_meta",
          sourceLine: ctx.lineNumber,
          sourceOrdinal: ordinal,
          sessionId: payload.session_id ?? payload.id ?? null,
          cwd: payload.cwd ?? null,
          cliVersion: payload.cli_version ?? null,
          modelProvider: payload.model_provider ?? null,
          note: "session-header: provenance only, no canonical event"
        });
        return;
      }

      if (rec.type === "compacted") {
        // Explicit truncation marker: post-compaction history is incomplete in this rollout. Surfaced, not hidden.
        ctx.stats.compactedEvents = (ctx.stats.compactedEvents ?? 0) + 1;
        const marker = typeof payload.message === "string" ? payload.message.trim() : "";
        ctx.emit(
          {
            type: "observation.received",
            id: createEventId(),
            runId: ctx.runId,
            observationId: `cxobs-${ctx.lineNumber}`,
            source: "codex.compacted",
            summary: truncate(
              `History truncated here by Codex compaction${marker ? `: ${marker}` : " (replacement_history in raw layer)"}. Earlier turns are not present in this rollout.`,
              ctx.maxContentChars
            ),
            timestamp: ts
          },
          { sourceOrdinal: ordinal, payloadType: "compacted" },
          "compaction-marker: post-compaction history is explicitly incomplete"
        );
        return;
      }

      if (rec.type === "response_item") {
        if (payloadType === "message") {
          const role = String(payload.role ?? "<missing-role>");
          const canonicalRole = role === "developer" ? "system" : role;
          if (canonicalRole !== "user" && canonicalRole !== "assistant" && canonicalRole !== "system") {
            ctx.skip(`response_item.message.role.${role}`);
            return;
          }
          const text = truncate(contentText(payload.content), ctx.maxContentChars);
          if (text.trim()) {
            ctx.stats.messages += 1;
            ctx.emit(
              {
                type: "message.sent",
                id: createEventId(),
                runId: ctx.runId,
                messageId: `cxmsg-${ctx.lineNumber}`,
                role: canonicalRole,
                content: text,
                timestamp: ts
              },
              { sourceOrdinal: ordinal, payloadType: "message" }
            );
          }
          return;
        }

        if (payloadType === "function_call" || payloadType === "custom_tool_call") {
          const toolCallId = String(payload.call_id ?? `tool-${ctx.lineNumber}`);
          const tool = String(payload.name ?? "<unknown>");
          pendingToolCalls.set(toolCallId, { tool, line: ctx.lineNumber });
          ctx.stats.toolCallsRequested += 1;
          ctx.emit(
            {
              type: "tool_call.requested",
              id: createEventId(),
              runId: ctx.runId,
              toolCallId,
              tool,
              input: toolInputOf(payload),
              timestamp: ts
            },
            { sourceOrdinal: ordinal, payloadType }
          );
          return;
        }

        if (payloadType === "function_call_output" || payloadType === "custom_tool_call_output") {
          const toolCallId = String(payload.call_id ?? "");
          const pending = toolCallId ? pendingToolCalls.get(toolCallId) : undefined;
          const outputText = truncate(toolOutputText(payload) || "[empty tool output]", ctx.maxContentChars);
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
              { sourceOrdinal: ordinal, payloadType }
            );
          } else {
            // Unpaired result: keep as observation, provenance preserved.
            ctx.emit(
              {
                type: "observation.received",
                id: createEventId(),
                runId: ctx.runId,
                observationId: `cxobs-${ctx.lineNumber}`,
                source: "codex.tool_output",
                summary: outputText,
                timestamp: ts
              },
              { sourceOrdinal: ordinal, payloadType },
              "unpaired-tool-output:observation-fallback"
            );
          }
          return;
        }

        if (payloadType === "reasoning") {
          // Untrusted reasoning subtype: preserved in raw layer; not mapped in v0 (channel decision pending).
          ctx.stats.reasoningBlocks = (ctx.stats.reasoningBlocks ?? 0) + 1;
          ctx.meta({
            eventType: "skipped.reasoning",
            sourceLine: ctx.lineNumber,
            sourceOrdinal: ordinal,
            payloadType,
            note: "untrusted-reasoning-subtype: raw-preserved, canonical channel decision pending"
          });
          return;
        }

        ctx.skip(`response_item.${payloadType ?? "<none>"}`);
        return;
      }

      if (rec.type === "event_msg") {
        // Harness/transport event stream: unmapped by design in v0, preserved in raw layer.
        ctx.skip(`event_msg.${payloadType ?? "<none>"}`);
        return;
      }

      if (rec.type === "turn_context") {
        // Per-turn harness context: unmapped by design in v0, preserved in raw layer.
        ctx.skip("turn_context");
        return;
      }

      ctx.skip(rec.type ?? "<missing-type>");
    }
  };
}

/** Backward-compatible entry point: delegates to the shared SDK runner. */
export async function importCodexSession(options: CodexImportOptions): Promise<CodexImportStats> {
  const stats = await runAdapterImport(createCodexAdapter(), options);
  return {
    ...stats,
    reasoningBlocks: stats.platformStats.reasoningBlocks ?? 0,
    compactedEvents: stats.platformStats.compactedEvents ?? 0
  };
}

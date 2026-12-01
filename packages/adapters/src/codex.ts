import { createEventId, TraceRecorder, projectAgentDOM, type AgentEvent, type RunStatus } from "@agentwright/core";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { contractEventFromConfig, defaultImportContractConfig, defaultImportContractEvent } from "./claude-code.js";
import type { ContractConfig } from "./contract-config.js";
import { extractAnnotations } from "./kappa.js";
import { spliceWiringBeforeRunFinished, wireCheckpointsFromConfig } from "./wire.js";

/**
 * Offline converter: Codex rollout session (.jsonl.zst or decompressed .jsonl) -> canonical AgentTrace (SPEC §3).
 *
 * Dual-layer output (G2 contract):
 *  - raw/           byte-identical copy of the source file (never committed; outDir under test-results/)
 *  - trace.json     normalized AgentTraceV005
 *  - mapping.jsonl  session meta + per-event provenance (sourceLine + sourceOrdinal) + unmapped inventory
 *
 * Source format (docs/adapter-notes/codex-schema-2026-11-27.md): dual-layer records
 * {timestamp, ordinal, type, payload}; ordinal is strictly monotonic; tool calls pair by call_id.
 * compacted records are surfaced as observations — history truncation is an explicit fact, not hidden.
 * Field tri-state (SPEC §3.2): only structural facts are mapped; no inferred content is fabricated.
 */

export type CodexImportStats = {
  totalLines: number;
  parsedLines: number;
  mappedLines: number;
  unmappedLines: number;
  unmappedByType: Record<string, number>;
  canonicalEvents: number;
  degradationWarning?: string;
  eventsEmitted: number;
  messages: number;
  toolCallsRequested: number;
  toolCallsCompleted: number;
  reasoningBlocks: number;
  compactedEvents: number;
  rawSha256: string;
  traceSha256: string;
  outPaths: { raw: string; trace: string; mapping: string };
};

export type CodexImportOptions = {
  rawPath: string;
  outDir?: string;
  runId?: string;
  task?: string;
  sourceName?: string;
  finishStatus?: RunStatus;
  maxContentChars?: number;
  contractConfig?: ContractConfig;
};

type PendingToolCall = { tool: string; line: number };

function sha256File(filePath: string): string {
  return createHash("sha256").update(readFileSync(filePath)).digest("hex");
}

function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max)}…[truncated ${text.length - max} chars — see raw layer]`;
}

function readRawBytes(rawPath: string): Buffer {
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
}

/** Session slug: first 8 hex chars of the rollout uuid embedded in the file name. */
function sessionSlug(rawPath: string): string {
  const base = path.basename(rawPath).replace(/\.(jsonl\.zst|zst|jsonl)$/i, "");
  const uuid = base.match(/([0-9a-f]{8})-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
  if (uuid) return uuid[1];
  return base.slice(0, 8) || base;
}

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

export async function importCodexSession(options: CodexImportOptions): Promise<CodexImportStats> {
  const rawPath = options.rawPath;
  const rawBytes = readRawBytes(rawPath);
  const sessionUuid = sessionSlug(rawPath);
  const outDir = options.outDir ?? path.join("test-results", "codex-import", sessionUuid);
  const runId = options.runId ?? `codex-${sessionUuid}`;
  const sourceName = options.sourceName ?? "codex";
  const finishStatus: RunStatus = options.finishStatus ?? "cancelled";
  const maxContentChars = options.maxContentChars ?? 4_000;

  const rawDir = path.join(outDir, "raw");
  mkdirSync(rawDir, { recursive: true });
  const rawCopyPath = path.join(rawDir, path.basename(rawPath));
  copyFileSync(rawPath, rawCopyPath);

  const lines = rawBytes.toString("utf8").split(/\r?\n/);
  const events: AgentEvent[] = [];
  const mapping: Array<Record<string, unknown>> = [];
  const unmappedByType: Record<string, number> = {};
  const pendingToolCalls = new Map<string, PendingToolCall>();
  const bumpUnmapped = (key: string) => {
    unmappedByType[key] = (unmappedByType[key] ?? 0) + 1;
  };
  let canonicalEvents = 0;
  const emit = (event: AgentEvent, line: number, ordinal: number | null, payloadType: string | null, note?: string) => {
    events.push(event);
    if (!note) canonicalEvents += 1;
    mapping.push({
      eventId: event.id,
      eventType: event.type,
      sourceLine: line,
      sourceOrdinal: ordinal,
      payloadType: payloadType ?? null,
      note: note ?? null
    });
  };

  let firstUserText: string | null = null;
  let firstUserTextAny: string | null = null;
  let parsedLines = 0;
  let messages = 0;
  let toolCallsRequested = 0;
  let toolCallsCompleted = 0;
  let reasoningBlocks = 0;
  let compactedEvents = 0;

  const timestampOf = (rec: { timestamp?: string }): number => {
    const parsed = rec.timestamp ? Date.parse(rec.timestamp) : NaN;
    return Number.isNaN(parsed) ? Date.now() : parsed;
  };

  // Pass 1: locate the first genuine user prompt for the default task label. Codex injects
  // AGENTS.md instructions as user-role records; they are preamble, not the user's task.
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const rec = JSON.parse(trimmed) as {
        type?: string;
        payload?: { type?: string; role?: string; content?: unknown };
      };
      if (rec.type === "response_item" && rec.payload?.type === "message" && rec.payload.role === "user") {
        const text = contentText(rec.payload.content).trim();
        if (!text) continue;
        if (firstUserTextAny === null) firstUserTextAny = truncate(text, 200);
        if (!text.startsWith("# AGENTS.md") && firstUserText === null) {
          firstUserText = truncate(text, 200);
          break;
        }
      }
    } catch {
      // unparseable line: inventoried in pass 2
    }
  }
  const task = options.task ?? firstUserText ?? firstUserTextAny ?? "imported session";

  const runStarted: AgentEvent = {
    type: "run.started",
    id: createEventId(),
    runId,
    task,
    timestamp: Date.now()
  };
  emit(runStarted, 0, null, null, "synthetic-run-start");

  // Non-vacuous gating (SPEC §3): imported traces must carry a declared contract,
  // otherwise gates evaluate vacuously ("no findings" reads as "pass").
  emit(
    options.contractConfig
      ? contractEventFromConfig(options.contractConfig, runId, Date.now())
      : defaultImportContractEvent(runId, Date.now()),
    0,
    null,
    null,
    options.contractConfig ? "configured-import-contract" : "default-import-contract"
  );

  let lineNumber = 0;
  for (const line of lines) {
    lineNumber += 1;
    const trimmed = line.trim();
    if (!trimmed) continue;
    let rec: { timestamp?: string; ordinal?: number; type?: string; payload?: unknown };
    try {
      rec = JSON.parse(trimmed);
    } catch {
      bumpUnmapped("<unparseable>");
      continue;
    }
    parsedLines += 1;
    const ts = timestampOf(rec);
    const ordinal = typeof rec.ordinal === "number" ? rec.ordinal : null;
    const payload = (rec.payload && typeof rec.payload === "object" ? rec.payload : {}) as Record<string, unknown>;
    const payloadType = payload.type === undefined ? null : String(payload.type);

    if (rec.type === "session_meta") {
      // Session header: cwd/cli_version/model_provider are provenance facts, recorded in mapping only.
      mapping.push({
        eventId: null,
        eventType: "meta.session_meta",
        sourceLine: lineNumber,
        sourceOrdinal: ordinal,
        sessionId: payload.session_id ?? payload.id ?? null,
        cwd: payload.cwd ?? null,
        cliVersion: payload.cli_version ?? null,
        modelProvider: payload.model_provider ?? null,
        note: "session-header: provenance only, no canonical event"
      });
      continue;
    }

    if (rec.type === "compacted") {
      // Explicit truncation marker: post-compaction history is incomplete in this rollout. Surfaced, not hidden.
      compactedEvents += 1;
      const marker = typeof payload.message === "string" ? payload.message.trim() : "";
      emit(
        {
          type: "observation.received",
          id: createEventId(),
          runId,
          observationId: `cxobs-${lineNumber}`,
          source: "codex.compacted",
          summary: truncate(
            `History truncated here by Codex compaction${marker ? `: ${marker}` : " (replacement_history in raw layer)"}. Earlier turns are not present in this rollout.`,
            maxContentChars
          ),
          timestamp: ts
        },
        lineNumber,
        ordinal,
        "compacted",
        "compaction-marker: post-compaction history is explicitly incomplete"
      );
      continue;
    }

    if (rec.type === "response_item") {
      if (payloadType === "message") {
        const role = String(payload.role ?? "<missing-role>");
        const canonicalRole = role === "developer" ? "system" : role;
        if (canonicalRole !== "user" && canonicalRole !== "assistant" && canonicalRole !== "system") {
          bumpUnmapped(`response_item.message.role.${role}`);
          continue;
        }
        const text = truncate(contentText(payload.content), maxContentChars);
        if (text.trim()) {
          messages += 1;
          emit(
            {
              type: "message.sent",
              id: createEventId(),
              runId,
              messageId: `cxmsg-${lineNumber}`,
              role: canonicalRole,
              content: text,
              timestamp: ts
            },
            lineNumber,
            ordinal,
            "message"
          );
        }
        continue;
      }

      if (payloadType === "function_call" || payloadType === "custom_tool_call") {
        const toolCallId = String(payload.call_id ?? `tool-${lineNumber}`);
        const tool = String(payload.name ?? "<unknown>");
        pendingToolCalls.set(toolCallId, { tool, line: lineNumber });
        toolCallsRequested += 1;
        emit(
          {
            type: "tool_call.requested",
            id: createEventId(),
            runId,
            toolCallId,
            tool,
            input: toolInputOf(payload),
            timestamp: ts
          },
          lineNumber,
          ordinal,
          payloadType
        );
        continue;
      }

      if (payloadType === "function_call_output" || payloadType === "custom_tool_call_output") {
        const toolCallId = String(payload.call_id ?? "");
        const pending = toolCallId ? pendingToolCalls.get(toolCallId) : undefined;
        const outputText = truncate(toolOutputText(payload) || "[empty tool output]", maxContentChars);
        if (pending) {
          toolCallsCompleted += 1;
          emit(
            {
              type: "tool_call.completed",
              id: createEventId(),
              runId,
              toolCallId,
              tool: pending.tool,
              output: outputText,
              timestamp: ts
            },
            lineNumber,
            ordinal,
            payloadType
          );
        } else {
          // Unpaired result: keep as observation, provenance preserved.
          emit(
            {
              type: "observation.received",
              id: createEventId(),
              runId,
              observationId: `cxobs-${lineNumber}`,
              source: "codex.tool_output",
              summary: outputText,
              timestamp: ts
            },
            lineNumber,
            ordinal,
            payloadType,
            "unpaired-tool-output:observation-fallback"
          );
        }
        continue;
      }

      if (payloadType === "reasoning") {
        // Untrusted reasoning subtype: preserved in raw layer; not mapped in v0 (channel decision pending).
        reasoningBlocks += 1;
        mapping.push({
          eventId: null,
          eventType: "skipped.reasoning",
          sourceLine: lineNumber,
          sourceOrdinal: ordinal,
          payloadType,
          note: "untrusted-reasoning-subtype: raw-preserved, canonical channel decision pending"
        });
        continue;
      }

      bumpUnmapped(`response_item.${payloadType ?? "<none>"}`);
      continue;
    }

    if (rec.type === "event_msg") {
      // Harness/transport event stream: unmapped by design in v0, preserved in raw layer.
      bumpUnmapped(`event_msg.${payloadType ?? "<none>"}`);
      continue;
    }

    if (rec.type === "turn_context") {
      // Per-turn harness context: unmapped by design in v0, preserved in raw layer.
      bumpUnmapped("turn_context");
      continue;
    }

    bumpUnmapped(rec.type ?? "<missing-type>");
  }

  const runFinished: AgentEvent = {
    type: "run.finished",
    id: createEventId(),
    runId,
    status: finishStatus,
    timestamp: Date.now()
  };
  emit(runFinished, lineNumber + 1, null, null, "synthetic-run-finish");

  // Fail loud on likely upstream format drift: a session that parses (or all-fails
  // to parse) without producing a single canonical event would otherwise import as
  // a vacuous trace that reads as an honest empty session.
  const unparseableLines = unmappedByType["<unparseable>"] ?? 0;
  if (canonicalEvents === 0 && (parsedLines > 0 || unparseableLines > 0)) {
    throw new Error(
      `Import produced no canonical events (${parsedLines} parsed, ${unparseableLines} unparseable session lines) — `
      + `the upstream session format may have changed. Raw session copy preserved at ${rawCopyPath} for diagnosis.`
    );
  }
  // Soft degradation signal: when the raw layer holds most of the session, say so
  // (mapping.jsonl + stats) instead of a silent lossy import. 0.8 rather than the
  // naive 0.5: healthy sessions legitimately carry 50-70% harness/unmapped lines.
  const unmappedLinesTotal = Object.values(unmappedByType).reduce((sum, count) => sum + count, 0);
  const unmappedRatio = parsedLines > 0 ? unmappedLinesTotal / parsedLines : 0;
  const degradationWarning =
    canonicalEvents > 0 && unmappedRatio >= 0.8
      ? `Most of this session (${Math.round(unmappedRatio * 100)}% of parsed lines) was preserved in the raw layer without canonical mapping — see the unmapped-inventory entry in mapping.jsonl.`
      : undefined;

  // SPEC §7.1 κ wiring: deterministic checkpoint satisfaction from annotations
  // (mirrors the claude-code import path; κ proposals splice before run.finished
  // so the evidence chain is auditable — kappa.ts implementation constraint #3).
  const contractConfig = options.contractConfig ?? defaultImportContractConfig();
  const annotations = extractAnnotations(events, contractConfig.kappaTier);
  const wired = wireCheckpointsFromConfig(events, annotations, contractConfig);
  const finalEvents = spliceWiringBeforeRunFinished(events, [...annotations, ...wired]);

  const recorder = new TraceRecorder(runId, { name: sourceName, adapter: "codex" });
  const trace = recorder.createTrace(finalEvents, projectAgentDOM(finalEvents));

  const tracePath = path.join(outDir, "trace.json");
  const mappingPath = path.join(outDir, "mapping.jsonl");
  writeFileSync(tracePath, JSON.stringify(trace, null, 2), "utf8");
  const mappingLines = [
    JSON.stringify({ kind: "raw", path: rawCopyPath, sha256: sha256File(rawCopyPath), totalLines: lines.length }),
    ...mapping.map((entry) => JSON.stringify(entry)),
    JSON.stringify({ kind: "unmapped-inventory", byType: unmappedByType }),
    ...(degradationWarning ? [JSON.stringify({ kind: "degradation-warning", unmappedRatio, note: degradationWarning })] : []),
    JSON.stringify({ kind: "stats", parsedLines, mappedLines: mapping.filter((m) => m.eventId !== null).length })
  ];
  writeFileSync(mappingPath, `${mappingLines.join("\n")}\n`, "utf8");

  const mappedLines = mapping.filter((m) => m.eventId !== null).length;
  return {
    totalLines: lines.length,
    parsedLines,
    mappedLines,
    unmappedLines: Object.values(unmappedByType).reduce((sum, count) => sum + count, 0),
    unmappedByType,
    canonicalEvents,
    degradationWarning,
    eventsEmitted: events.length,
    messages,
    toolCallsRequested,
    toolCallsCompleted,
    reasoningBlocks,
    compactedEvents,
    rawSha256: sha256File(rawCopyPath),
    traceSha256: sha256File(tracePath),
    outPaths: { raw: rawCopyPath, trace: tracePath, mapping: mappingPath }
  };
}

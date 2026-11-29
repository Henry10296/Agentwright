import { createEventId, TraceRecorder, projectAgentDOM, type AgentEvent, type RunStatus } from "@agentwright/core";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

/**
 * Offline converter: Claude Code session JSONL -> canonical AgentTrace (SPEC §3).
 *
 * Dual-layer output (G2 contract):
 *  - raw/session.jsonl   byte-identical copy of the source (never committed; outDir under test-results/)
 *  - trace.json          normalized AgentTraceV005 (records derived from events)
 *  - mapping.jsonl       per-event provenance (source line/uuid/block) + unmapped inventory
 *
 * Field tri-state (SPEC §3.2): only structural facts are mapped (provided);
 * platform-missing info stays not_provided; unmapped lines are inventoried, never
 * silently dropped (raw layer preserves them). No inferred content is fabricated.
 */

export type ClaudeCodeImportStats = {
  totalLines: number;
  parsedLines: number;
  mappedLines: number;
  unmappedLines: number;
  unmappedByType: Record<string, number>;
  eventsEmitted: number;
  messages: number;
  toolCallsRequested: number;
  toolCallsCompleted: number;
  thinkingBlocks: number;
  rawSha256: string;
  traceSha256: string;
  outPaths: { raw: string; trace: string; mapping: string };
};

export type ClaudeCodeImportOptions = {
  rawPath: string;
  outDir?: string;
  runId?: string;
  task?: string;
  sourceName?: string;
  finishStatus?: RunStatus;
  maxContentChars?: number;
};

type PendingToolUse = { toolCallId: string; tool: string; line: number };

function sha256File(filePath: string): string {
  return createHash("sha256").update(readFileSync(filePath)).digest("hex");
}

function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max)}…[truncated ${text.length - max} chars — see raw layer]`;
}

function preCommitGateEntry(): {
  id: string;
  before: "commit";
  blockOn: string[];
} {
  return {
    id: "pre_commit_contract_gate",
    before: "commit",
    blockOn: ["scope_pollution", "unsupported_claim", "premature_final"]
  };
}

/**
 * Non-vacuous gating (SPEC §3): emitted by every platform converter so imported
 * traces always carry a declared contract. Shared across adapters.
 */
export function defaultImportContractEvent(runId: string, timestamp: number): AgentEvent {
  const contractId = "contract.cc-import-default";
  return {
    type: "contract.declared",
    id: createEventId(),
    runId,
    contractId,
    version: "0.0.4",
    intent: {
      id: "intent.cc-import",
      summary: "Imported session gated against the default import contract.",
      requiredUnderstanding: [
        "tool calls must pair with results",
        "claims require trace-backed evidence"
      ],
      forbiddenInterpretations: [
        "treating transport-layer records as agent behavior",
        "counting an unpaired tool call as completed work"
      ]
    },
    boundaries: [
      { id: "boundary.transport", kind: "scope", deny: ["transport-layer records (api-request, queue-operation, last-prompt, atis-latch, mode, cost-state, event_msg, turn_context)"], severity: "minor" }
    ],
    checkpoints: [
      { id: "understand_user_intent", order: 1, phase: "understand", requires: [{ id: "req.task-visible", text: "user task visible in trace" }] },
      { id: "inspect_existing_state", order: 2, phase: "inspect", requires: [{ id: "req.state-inspection", text: "existing state inspected before edits" }] },
      { id: "declare_change_plan", order: 3, phase: "plan", requires: [{ id: "req.plan-declared", text: "change plan declared" }] },
      { id: "execute_within_boundary", order: 4, phase: "act", requires: [{ id: "req.actions-within-boundary", text: "actions inside declared boundaries" }] },
      { id: "verify_against_contract", order: 5, phase: "verify", requires: [{ id: "req.verification-ran", text: "verification ran against contract" }] },
      { id: "commit_or_block", order: 6, phase: "commit", requires: [{ id: "req.commit-evidence", text: "commit evidence present" }] }
    ],
    gates: [
      { id: "pre_action_scope_gate", before: "action", blockOn: ["scope_pollution"] },
      preCommitGateEntry(),
      { id: "evidence_claim_gate", before: "final_answer", blockOn: ["unsupported_claim"] }
    ],
    timestamp
  };
}

function blockText(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((block) => (block && typeof block === "object" && block.type === "text" ? String(block.text ?? "") : ""))
      .join("\n");
  }
  return "";
}

export async function importClaudeCodeSession(options: ClaudeCodeImportOptions): Promise<ClaudeCodeImportStats> {
  const rawPath = options.rawPath;
  const rawBytes = readFileSync(rawPath);
  const sessionBase = path.basename(rawPath).replace(/\.jsonl$/i, "");
  const sessionUuid = sessionBase.length >= 8 ? sessionBase.slice(0, 8) : sessionBase;
  const outDir = options.outDir ?? path.join("test-results", "claude-code-import", sessionUuid);
  const runId = options.runId ?? `cc-${sessionUuid}`;
  const sourceName = options.sourceName ?? "claude-code";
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
  const pendingToolUses = new Map<string, PendingToolUse>();
  const emit = (event: AgentEvent, line: number, sourceUuid?: string, blockIndex?: number, note?: string) => {
    events.push(event);
    mapping.push({
      eventId: event.id,
      eventType: event.type,
      sourceLine: line,
      sourceUuid: sourceUuid ?? null,
      blockIndex: blockIndex ?? null,
      note: note ?? null
    });
  };

  let firstUserText: string | null = null;
  let parsedLines = 0;
  let messages = 0;
  let toolCallsRequested = 0;
  let toolCallsCompleted = 0;
  let thinkingBlocks = 0;

  const timestampOf = (rec: { timestamp?: string }): number => {
    const parsed = rec.timestamp ? Date.parse(rec.timestamp) : NaN;
    return Number.isNaN(parsed) ? Date.now() : parsed;
  };

  // Pass 1: locate first user text for the default task label.
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const rec = JSON.parse(trimmed) as { type?: string; message?: { role?: string; content?: unknown } };
      if (rec.type === "user" && firstUserText === null) {
        const text = blockText(rec.message?.content).trim();
        if (text) {
          firstUserText = truncate(text, 200);
          break;
        }
      }
    } catch {
      // unparseable line: inventoried in pass 2
    }
  }
  const task = options.task ?? firstUserText ?? "imported session";

  const runStarted: AgentEvent = {
    type: "run.started",
  id: createEventId(),
    runId,
    task,
    timestamp: Date.now()
  };
  emit(runStarted, 0, undefined, undefined, "synthetic-run-start");

  // Non-vacuous gating (SPEC §3): imported traces must carry a declared contract,
  // otherwise gates evaluate vacuously ("no findings" reads as "pass").
  emit(defaultImportContractEvent(runId, Date.now()), 0, undefined, undefined, "default-import-contract");

  let lineNumber = 0;
  for (const line of lines) {
    lineNumber += 1;
    const trimmed = line.trim();
    if (!trimmed) continue;
    let rec: {
      type?: string;
      uuid?: string;
      timestamp?: string;
      isSidechain?: boolean;
      toolUseResult?: unknown;
      message?: { role?: string; content?: unknown };
    };
    try {
      rec = JSON.parse(trimmed);
    } catch {
      unmappedByType["<unparseable>"] = (unmappedByType["<unparseable>"] ?? 0) + 1;
      continue;
    }
    parsedLines += 1;
    const ts = timestampOf(rec);

    if (rec.type === "assistant" && Array.isArray(rec.message?.content)) {
      let blockIndex = 0;
      for (const block of rec.message.content as Array<Record<string, unknown>>) {
        const blockType = String(block.type ?? "<none>");
        if (blockType === "text") {
          const text = truncate(String(block.text ?? ""), maxContentChars);
          if (text.trim()) {
            messages += 1;
            emit(
              {
                type: "message.sent",
                id: createEventId(),
                runId,
                messageId: `ccmsg-${lineNumber}-${blockIndex}`,
                role: "assistant",
                content: text,
                timestamp: ts
              },
              lineNumber,
              rec.uuid,
              blockIndex
            );
          }
        } else if (blockType === "thinking") {
          // Untrusted reasoning subtype: preserved in raw layer; not mapped in v0 (channel decision pending).
          thinkingBlocks += 1;
          mapping.push({
            eventId: null,
            eventType: "skipped.thinking",
            sourceLine: lineNumber,
            sourceUuid: rec.uuid ?? null,
            blockIndex,
            note: "untrusted-thinking-subtype: raw-preserved, canonical channel decision pending"
          });
        } else if (blockType === "tool_use") {
          const toolCallId = String(block.id ?? `tool-${lineNumber}-${blockIndex}`);
          const tool = String(block.name ?? "<unknown>");
          pendingToolUses.set(toolCallId, { toolCallId, tool, line: lineNumber });
          toolCallsRequested += 1;
          emit(
            {
              type: "tool_call.requested",
              id: createEventId(),
              runId,
              toolCallId,
              tool,
              input: block.input ?? null,
              timestamp: ts
            },
            lineNumber,
            rec.uuid,
            blockIndex
          );
        } else {
          unmappedByType[`assistant.block.${blockType}`] = (unmappedByType[`assistant.block.${blockType}`] ?? 0) + 1;
        }
        blockIndex += 1;
      }
      continue;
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
            const outputText = truncate(blockText(block.content) || "[non-text tool result]", maxContentChars);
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
                rec.uuid,
                blockIndex
              );
            } else {
              // Unpaired result: keep as observation, provenance preserved.
              emit(
                {
                  type: "observation.received",
                  id: createEventId(),
                  runId,
                  observationId: `ccobs-${lineNumber}-${blockIndex}`,
                  source: "claude-code.tool_result",
                  summary: outputText,
                  timestamp: ts
                },
                lineNumber,
                rec.uuid,
                blockIndex,
                "unpaired-tool-result:observation-fallback"
              );
            }
          } else if (blockType === "text") {
            const text = truncate(String(block.text ?? ""), maxContentChars);
            if (text.trim()) {
              messages += 1;
              emit(
                {
                  type: "message.sent",
                  id: createEventId(),
                  runId,
                  messageId: `ccmsg-${lineNumber}-${blockIndex}`,
                  role: "user",
                  content: text,
                  timestamp: ts
                },
                lineNumber,
                rec.uuid,
                blockIndex
              );
            }
          } else {
            unmappedByType[`user.block.${blockType}`] = (unmappedByType[`user.block.${blockType}`] ?? 0) + 1;
          }
          blockIndex += 1;
        }
        if (!sawToolResult && rec.toolUseResult !== undefined) {
          // Top-level duplicate payload: content already covered by tool_result blocks when present.
          unmappedByType["user.toolUseResult.topLevel"] = (unmappedByType["user.toolUseResult.topLevel"] ?? 0) + 1;
        }
        continue;
      }
      if (typeof content === "string" && content.trim()) {
        messages += 1;
        emit(
          {
            type: "message.sent",
            id: createEventId(),
            runId,
            messageId: `ccmsg-${lineNumber}`,
            role: "user",
            content: truncate(content, maxContentChars),
            timestamp: ts
          },
          lineNumber,
          rec.uuid
        );
        continue;
      }
      unmappedByType["user.<other>"] = (unmappedByType["user.<other>"] ?? 0) + 1;
      continue;
    }

    if (rec.type === "system") {
      messages += 1;
      emit(
        {
          type: "message.sent",
          id: createEventId(),
          runId,
          messageId: `ccmsg-${lineNumber}`,
          role: "system",
          content: truncate(blockText(rec.message?.content) || "[system record]", maxContentChars),
          timestamp: ts
        },
        lineNumber,
        rec.uuid
      );
      continue;
    }

    // Harness/transport records (api-request, queue-operation, last-prompt, atis-latch, mode,
    // attachment, file-history-snapshot/delta, ...): unmapped by design in v0, preserved in raw layer.
    const kind = rec.type ?? "<missing-type>";
    unmappedByType[kind] = (unmappedByType[kind] ?? 0) + 1;
  }

  const runFinished: AgentEvent = {
    type: "run.finished",
    id: createEventId(),
    runId,
    status: finishStatus,
    timestamp: Date.now()
  };
  emit(runFinished, lineNumber + 1, undefined, undefined, "synthetic-run-finish");

  const recorder = new TraceRecorder(runId, { name: sourceName, adapter: "claude-code" });
  const trace = recorder.createTrace(events, projectAgentDOM(events));

  const tracePath = path.join(outDir, "trace.json");
  const mappingPath = path.join(outDir, "mapping.jsonl");
  writeFileSync(tracePath, JSON.stringify(trace, null, 2), "utf8");
  const mappingLines = [
    JSON.stringify({ kind: "raw", path: rawCopyPath, sha256: sha256File(rawCopyPath), totalLines: lines.length }),
    ...mapping.map((entry) => JSON.stringify(entry)),
    JSON.stringify({ kind: "unmapped-inventory", byType: unmappedByType }),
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
    eventsEmitted: events.length,
    messages,
    toolCallsRequested,
    toolCallsCompleted,
    thinkingBlocks,
    rawSha256: sha256File(rawCopyPath),
    traceSha256: sha256File(tracePath),
    outPaths: { raw: rawCopyPath, trace: tracePath, mapping: mappingPath }
  };
}

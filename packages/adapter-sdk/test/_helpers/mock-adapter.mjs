// Mock platform adapter for the adapter-sdk contract suite (SPEC §3): one JSON
// record per line, {"kind": ...}. Implements only the mapping differences — the
// runner owns every honesty discipline (checksums, guards, inventory, pairing
// counting), which is exactly what makes it the right probe for the suite.
//
// Record grammar:
//   {"kind":"user"|"assistant","text":...}  -> message.sent (role user/assistant)
//   {"kind":"tool_call","id","tool"}        -> tool_call.requested (pairing Map)
//   {"kind":"tool_result","id","output"}    -> tool_call.completed
//   {"kind":"tool_result", <unmatched id>}  -> observation.received (fallback note)
//   anything else (e.g. {"kind":"mystery_thing"}) -> ctx.skip("mock.<kind>")
//
// Factory form: pairing state is a per-import closure, mirroring the real adapters.
import { createEventId } from "@agentwright/core";
import { truncate } from "../../dist/utils.js";

export function createMockAdapter() {
  const pendingToolCalls = new Map();

  return {
    name: "mock-agent",
    runIdPrefix: "mk",

    detect(ctx) {
      const parsed = ctx.parsedFirstLine;
      return parsed !== null && typeof parsed === "object" && "kind" in parsed;
    },

    firstTaskLabel(parsedRecords) {
      for (const rec of parsedRecords) {
        if (rec && rec.kind === "user" && typeof rec.text === "string" && rec.text.trim()) {
          return truncate(rec.text.trim(), 200);
        }
      }
      return null;
    },

    mapRecord(rec, ctx) {
      const kind = rec && typeof rec === "object" ? rec.kind : undefined;
      const ts = Date.now();

      if (kind === "user" || kind === "assistant") {
        const text = typeof rec.text === "string" ? rec.text : "";
        if (!text.trim()) {
          ctx.skip(`mock.${kind}.empty-text`);
          return;
        }
        ctx.stats.messages += 1;
        ctx.emit({
          type: "message.sent",
          id: createEventId(),
          runId: ctx.runId,
          messageId: `mk-msg-${ctx.lineNumber}`,
          role: kind,
          content: truncate(text, ctx.maxContentChars),
          timestamp: ts
        });
        return;
      }

      if (kind === "tool_call") {
        const toolCallId = String(rec.id ?? `tool-${ctx.lineNumber}`);
        const tool = String(rec.tool ?? "<unknown>");
        pendingToolCalls.set(toolCallId, tool);
        ctx.stats.toolCallsRequested += 1;
        ctx.emit({
          type: "tool_call.requested",
          id: createEventId(),
          runId: ctx.runId,
          toolCallId,
          tool,
          input: rec.input ?? null,
          timestamp: ts
        });
        return;
      }

      if (kind === "tool_result") {
        const toolCallId = String(rec.id ?? "");
        const pending = toolCallId ? pendingToolCalls.get(toolCallId) : undefined;
        const output = truncate(typeof rec.output === "string" ? rec.output : JSON.stringify(rec.output ?? null), ctx.maxContentChars);
        if (pending) {
          ctx.stats.toolCallsCompleted += 1;
          ctx.emit({
            type: "tool_call.completed",
            id: createEventId(),
            runId: ctx.runId,
            toolCallId,
            tool: pending,
            output,
            timestamp: ts
          });
        } else {
          // Unpaired result: kept as an observation, provenance preserved — same
          // fallback discipline as the claude-code / codex adapters.
          ctx.emit(
            {
              type: "observation.received",
              id: createEventId(),
              runId: ctx.runId,
              observationId: `mkobs-${ctx.lineNumber}`,
              source: "mock.tool_result",
              summary: output,
              timestamp: ts
            },
            undefined,
            "unpaired-tool-result:observation-fallback"
          );
        }
        return;
      }

      ctx.skip(`mock.${kind ?? "<missing-kind>"}`);
    }
  };
}

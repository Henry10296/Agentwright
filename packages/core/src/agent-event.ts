export type RunStatus = "passed" | "failed" | "cancelled";
export type ViolationSeverity = "soft" | "hard";
export type MessageRole = "user" | "assistant" | "system";
export type DecisionKind = "final_answer" | "tool_use";

export type AgentEvent =
  | { type: "run.started"; id: string; runId: string; task: string; timestamp: number }
  | { type: "message.sent"; id: string; runId: string; messageId: string; role: MessageRole; content: string; timestamp: number }
  | { type: "state.changed"; id: string; runId: string; from?: string; to: string; timestamp: number }
  | { type: "tool_call.requested"; id: string; runId: string; toolCallId: string; tool: string; input: unknown; timestamp: number }
  | { type: "tool_call.approved"; id: string; runId: string; toolCallId: string; tool: string; timestamp: number }
  | { type: "tool_call.blocked"; id: string; runId: string; toolCallId: string; tool: string; reason: string; timestamp: number }
  | { type: "tool_call.completed"; id: string; runId: string; toolCallId: string; tool: string; output: unknown; timestamp: number }
  | { type: "observation.received"; id: string; runId: string; observationId: string; source: string; summary: string; timestamp: number }
  | { type: "claim.created"; id: string; runId: string; claimId: string; text: string; sourceMessageId?: string; timestamp: number }
  | { type: "evidence.attached"; id: string; runId: string; claimId: string; evidenceId: string; source: string; timestamp: number }
  | { type: "obligation.created"; id: string; runId: string; obligationId: string; kind: string; targetId: string; timestamp: number }
  | { type: "obligation.resolved"; id: string; runId: string; obligationId: string; timestamp: number }
  | { type: "decision.proposed"; id: string; runId: string; decisionId: string; kind: DecisionKind; payload: unknown; timestamp: number }
  | { type: "decision.committed"; id: string; runId: string; decisionId: string; timestamp: number }
  | { type: "violation.raised"; id: string; runId: string; violationId: string; rule: string; targetId: string; severity: ViolationSeverity; timestamp: number }
  | { type: "run.finished"; id: string; runId: string; status: RunStatus; error?: string; timestamp: number };

const eventTypes = new Set([
  "run.started",
  "message.sent",
  "state.changed",
  "tool_call.requested",
  "tool_call.approved",
  "tool_call.blocked",
  "tool_call.completed",
  "observation.received",
  "claim.created",
  "evidence.attached",
  "obligation.created",
  "obligation.resolved",
  "decision.proposed",
  "decision.committed",
  "violation.raised",
  "run.finished"
]);

export function assertAgentEvent(event: AgentEvent): AgentEvent {
  const candidate = event as Partial<AgentEvent>;

  if (!candidate || typeof candidate !== "object") {
    throw new Error("AgentEvent must be an object");
  }

  if (!("type" in candidate) || typeof candidate.type !== "string" || !eventTypes.has(candidate.type)) {
    throw new Error("AgentEvent.type is invalid");
  }

  if (!candidate.id) throw new Error("AgentEvent.id is required");
  if (!candidate.runId) throw new Error("AgentEvent.runId is required");
  if (typeof candidate.timestamp !== "number") {
    throw new Error("AgentEvent.timestamp must be a number");
  }

  assertTargetIds(event);
  return event;
}

function assertTargetIds(event: AgentEvent): void {
  switch (event.type) {
    case "message.sent":
      assertRequired(event.messageId, "messageId");
      return;
    case "tool_call.requested":
    case "tool_call.approved":
    case "tool_call.blocked":
    case "tool_call.completed":
      assertRequired(event.toolCallId, "toolCallId");
      return;
    case "observation.received":
      assertRequired(event.observationId, "observationId");
      return;
    case "claim.created":
    case "evidence.attached":
      assertRequired(event.claimId, "claimId");
      return;
    case "obligation.created":
    case "obligation.resolved":
      assertRequired(event.obligationId, "obligationId");
      return;
    case "decision.proposed":
    case "decision.committed":
      assertRequired(event.decisionId, "decisionId");
      return;
    case "violation.raised":
      assertRequired(event.violationId, "violationId");
      assertRequired(event.targetId, "targetId");
      return;
    default:
      return;
  }
}

function assertRequired(value: string | undefined, name: string): void {
  if (!value) throw new Error(`AgentEvent.${name} is required`);
}


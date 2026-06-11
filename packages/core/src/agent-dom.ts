import type { AgentEvent, DecisionKind, MessageRole, RunStatus, ViolationSeverity } from "./agent-event.js";

export type AgentRunStatus = "idle" | "running" | "blocked" | "finished";
export type ToolCallStatus = "requested" | "approved" | "blocked" | "completed" | "failed";
export type ClaimStatus = "unsupported" | "supported" | "disputed";
export type ObligationStatus = "open" | "resolved";
export type DecisionStatus = "proposed" | "committed" | "blocked";

export type AgentRole =
  | "message"
  | "tool_call"
  | "observation"
  | "claim"
  | "evidence"
  | "obligation"
  | "decision"
  | "violation"
  | "state";

export type MessageNode = {
  role: "message";
  id: string;
  actor: MessageRole;
  content: string;
};

export type ToolCallNode = {
  role: "tool_call";
  id: string;
  name: string;
  input: unknown;
  status: ToolCallStatus;
};

export type ObservationNode = {
  role: "observation";
  id: string;
  source: string;
  summary: string;
};

export type ClaimNode = {
  role: "claim";
  id: string;
  text: string;
  evidenceIds: string[];
  obligationIds: string[];
  status: ClaimStatus;
};

export type EvidenceNode = {
  role: "evidence";
  id: string;
  claimId: string;
  source: string;
};

export type ObligationNode = {
  role: "obligation";
  id: string;
  kind: string;
  targetId: string;
  status: ObligationStatus;
};

export type DecisionNode = {
  role: "decision";
  id: string;
  name: DecisionKind;
  payload: unknown;
  status: DecisionStatus;
};

export type ViolationNode = {
  role: "violation";
  id: string;
  rule: string;
  targetId: string;
  severity: ViolationSeverity;
};

export type AgentDOM = {
  runId: string;
  task: string;
  status: AgentRunStatus;
  result?: RunStatus;
  state: { phase: string };
  messages: MessageNode[];
  toolCalls: ToolCallNode[];
  observations: ObservationNode[];
  claims: ClaimNode[];
  evidence: EvidenceNode[];
  obligations: ObligationNode[];
  decisions: DecisionNode[];
  violations: ViolationNode[];
};

export function createEmptyAgentDOM(runId = ""): AgentDOM {
  return {
    runId,
    task: "",
    status: "idle",
    state: { phase: "idle" },
    messages: [],
    toolCalls: [],
    observations: [],
    claims: [],
    evidence: [],
    obligations: [],
    decisions: [],
    violations: []
  };
}

export function projectAgentDOM(events: readonly AgentEvent[]): AgentDOM {
  const dom = createEmptyAgentDOM(events[0]?.runId ?? "");

  for (const event of events) {
    applyAgentEvent(dom, event);
  }

  return dom;
}

export function applyAgentEvent(dom: AgentDOM, event: AgentEvent): AgentDOM {
  if (!dom.runId) dom.runId = event.runId;
  if (dom.runId !== event.runId) {
    throw new Error(`Cannot project event for run ${event.runId} into DOM for run ${dom.runId}`);
  }

  switch (event.type) {
    case "run.started":
      dom.task = event.task;
      dom.status = "running";
      dom.state.phase = "running";
      return dom;
    case "message.sent":
      dom.messages.push({ role: "message", id: event.messageId, actor: event.role, content: event.content });
      return dom;
    case "state.changed":
      dom.state.phase = event.to;
      return dom;
    case "tool_call.requested":
      dom.toolCalls.push({ role: "tool_call", id: event.toolCallId, name: event.tool, input: event.input, status: "requested" });
      return dom;
    case "tool_call.approved":
      updateToolCall(dom, event.toolCallId, { status: "approved" });
      return dom;
    case "tool_call.blocked":
      updateToolCall(dom, event.toolCallId, { status: "blocked" });
      return dom;
    case "tool_call.completed":
      updateToolCall(dom, event.toolCallId, { status: "completed" });
      return dom;
    case "observation.received":
      dom.observations.push({ role: "observation", id: event.observationId, source: event.source, summary: event.summary });
      return dom;
    case "claim.created":
      dom.claims.push({ role: "claim", id: event.claimId, text: event.text, evidenceIds: [], obligationIds: [], status: "unsupported" });
      return dom;
    case "evidence.attached":
      dom.evidence.push({ role: "evidence", id: event.evidenceId, claimId: event.claimId, source: event.source });
      updateClaim(dom, event.claimId, (claim) => {
        if (!claim.evidenceIds.includes(event.evidenceId)) claim.evidenceIds.push(event.evidenceId);
        claim.status = "supported";
      });
      return dom;
    case "obligation.created":
      dom.obligations.push({ role: "obligation", id: event.obligationId, kind: event.kind, targetId: event.targetId, status: "open" });
      updateClaim(dom, event.targetId, (claim) => {
        if (!claim.obligationIds.includes(event.obligationId)) claim.obligationIds.push(event.obligationId);
      });
      return dom;
    case "obligation.resolved":
      updateObligation(dom, event.obligationId, { status: "resolved" });
      return dom;
    case "decision.proposed":
      dom.decisions.push({ role: "decision", id: event.decisionId, name: event.kind, payload: event.payload, status: "proposed" });
      return dom;
    case "decision.committed":
      updateDecision(dom, event.decisionId, { status: "committed" });
      return dom;
    case "violation.raised":
      dom.violations.push({ role: "violation", id: event.violationId, rule: event.rule, targetId: event.targetId, severity: event.severity });
      if (event.severity === "hard") dom.status = "blocked";
      return dom;
    case "run.finished":
      dom.status = "finished";
      dom.result = event.status;
      return dom;
  }
}

function updateToolCall(dom: AgentDOM, id: string, patch: Partial<ToolCallNode>): void {
  const node = dom.toolCalls.find((toolCall) => toolCall.id === id);
  if (!node) throw new Error(`Tool call not found: ${id}`);
  Object.assign(node, patch);
}

function updateClaim(dom: AgentDOM, id: string, update: (claim: ClaimNode) => void): void {
  const node = dom.claims.find((claim) => claim.id === id);
  if (node) update(node);
}

function updateObligation(dom: AgentDOM, id: string, patch: Partial<ObligationNode>): void {
  const node = dom.obligations.find((obligation) => obligation.id === id);
  if (!node) throw new Error(`Obligation not found: ${id}`);
  Object.assign(node, patch);
}

function updateDecision(dom: AgentDOM, id: string, patch: Partial<DecisionNode>): void {
  const node = dom.decisions.find((decision) => decision.id === id);
  if (!node) throw new Error(`Decision not found: ${id}`);
  Object.assign(node, patch);
}


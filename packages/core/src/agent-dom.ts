import type {
  AgentEvent,
  ArtifactKind,
  ArtifactSource,
  DecisionKind,
  EvidenceKind,
  EvidenceTargetType,
  FeedbackCategory,
  FeedbackDecision,
  FeedbackSeverity,
  FeedbackSource,
  MessageRole,
  RunStatus,
  ValidationKind,
  ValidationStatus,
  ValidationTargetType,
  ViolationSeverity
} from "./agent-event.js";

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
  | "artifact"
  | "validation"
  | "feedback"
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
  kind?: EvidenceKind;
  title?: string;
  summary?: string;
  claimId?: string;
  source?: string;
  artifactId?: string;
  path?: string;
  targets: Array<{ targetId: string; targetType: EvidenceTargetType }>;
};

export type ArtifactNode = {
  role: "artifact";
  id: string;
  kind: ArtifactKind;
  path: string;
  name: string;
  source: ArtifactSource;
  sha256: string;
  sizeBytes: number;
};

export type ValidationNode = {
  role: "validation";
  id: string;
  kind: ValidationKind;
  targetId: string;
  targetType: ValidationTargetType;
  status: "running" | ValidationStatus;
  summary?: string;
  evidenceIds: string[];
};

export type RegressionBindingNode = {
  testName: string;
  file: string;
  validationId: string;
  evidenceIds: string[];
};

export type FeedbackNode = {
  role: "feedback";
  id: string;
  source: FeedbackSource;
  targetId?: string;
  summary: string;
  severity: FeedbackSeverity;
  category?: FeedbackCategory;
  decision?: FeedbackDecision;
  reason?: string;
  regression?: RegressionBindingNode;
  resolution?: string;
  fixCommitHash?: string;
  status: "received" | "triaged" | "regression_added" | "closed";
  evidenceIds: string[];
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
  artifacts: ArtifactNode[];
  validations: ValidationNode[];
  feedback: FeedbackNode[];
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
    artifacts: [],
    validations: [],
    feedback: [],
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
      if ("targetId" in event) {
        const evidence = ensureEvidence(dom, event.evidenceId);
        evidence.targets.push({ targetId: event.targetId, targetType: event.targetType });
      } else {
        dom.evidence.push({ role: "evidence", id: event.evidenceId, claimId: event.claimId, source: event.source, targets: [] });
        updateClaim(dom, event.claimId, (claim) => {
          if (!claim.evidenceIds.includes(event.evidenceId)) claim.evidenceIds.push(event.evidenceId);
          claim.status = "supported";
        });
      }
      return dom;
    case "artifact.created":
      dom.artifacts.push({
        role: "artifact",
        id: event.artifactId,
        kind: event.kind,
        path: event.path,
        name: event.name,
        source: event.source,
        sha256: event.sha256,
        sizeBytes: event.sizeBytes
      });
      return dom;
    case "validation.started":
      dom.validations.push({
        role: "validation",
        id: event.validationId,
        kind: event.kind,
        targetId: event.targetId,
        targetType: event.targetType,
        status: "running",
        evidenceIds: []
      });
      return dom;
    case "validation.finished":
      updateValidation(dom, event.validationId, {
        status: event.status,
        summary: event.summary,
        evidenceIds: [...event.evidenceIds]
      });
      return dom;
    case "evidence.created":
      dom.evidence.push({
        role: "evidence",
        id: event.evidenceId,
        kind: event.kind,
        title: event.title,
        summary: event.summary,
        artifactId: event.artifactId,
        path: event.path,
        targets: []
      });
      return dom;
    case "feedback.received":
      dom.feedback.push({
        role: "feedback",
        id: event.feedbackId,
        source: event.source,
        targetId: event.targetId,
        summary: event.summary,
        severity: event.severity,
        status: "received",
        evidenceIds: [...event.evidenceIds]
      });
      return dom;
    case "feedback.triaged":
      updateFeedback(dom, event.feedbackId, {
        category: event.category,
        decision: event.decision,
        reason: event.reason,
        status: "triaged"
      });
      return dom;
    case "feedback.regression_added":
      updateFeedback(dom, event.feedbackId, {
        regression: {
          testName: event.testName,
          file: event.file,
          validationId: event.validationId,
          evidenceIds: [...event.evidenceIds]
        },
        status: "regression_added"
      });
      return dom;
    case "feedback.closed":
      updateFeedback(dom, event.feedbackId, {
        resolution: event.resolution,
        fixCommitHash: event.fixCommitHash,
        status: "closed"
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

function updateValidation(dom: AgentDOM, id: string, patch: Partial<ValidationNode>): void {
  const node = dom.validations.find((validation) => validation.id === id);
  if (!node) throw new Error(`Validation not found: ${id}`);
  Object.assign(node, patch);
}

function updateFeedback(dom: AgentDOM, id: string, patch: Partial<FeedbackNode>): void {
  const node = dom.feedback.find((feedback) => feedback.id === id);
  if (!node) throw new Error(`Feedback not found: ${id}`);
  Object.assign(node, patch);
}

function ensureEvidence(dom: AgentDOM, id: string): EvidenceNode {
  const existing = dom.evidence.find((evidence) => evidence.id === id);
  if (existing) return existing;

  const created: EvidenceNode = { role: "evidence", id, targets: [] };
  dom.evidence.push(created);
  return created;
}

function updateDecision(dom: AgentDOM, id: string, patch: Partial<DecisionNode>): void {
  const node = dom.decisions.find((decision) => decision.id === id);
  if (!node) throw new Error(`Decision not found: ${id}`);
  Object.assign(node, patch);
}


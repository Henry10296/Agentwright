export type RunStatus = "passed" | "failed" | "blocked" | "cancelled";
export type ViolationSeverity = "soft" | "hard";
export type MessageRole = "user" | "assistant" | "system";
export type DecisionKind = "final_answer" | "tool_use";
export type ArtifactKind = "html" | "js" | "css" | "json" | "markdown" | "text";
export type ArtifactSource = "model" | "manual_fix" | "test_fixture";
export type BuiltInValidationKind =
  | "html.syntax"
  | "html.contains_canvas"
  | "html.contains_script"
  | "html.contains_controls_text"
  | "trace.has_artifact"
  | "trace.has_validation"
  | "trace.has_feedback_if_failed"
  | "trace.has_regression_if_fixed"
  | "manual_playtest";
export type ValidationKind = BuiltInValidationKind | (string & {});
export type ValidationTargetType = "artifact" | "run" | "feedback" | "decision";
export type ValidationStatus = "passed" | "failed" | "blocked";
export type EvidenceKind = "text" | "file" | "validation_result" | "manual_note" | "console" | "screenshot";
export type EvidenceTargetType = "artifact" | "validation" | "feedback" | "decision" | "claim";
export type FeedbackSource = "user" | "tester" | "automated_check" | "visual_check";
export type FeedbackSeverity = "info" | "minor" | "major" | "blocking";
export type FeedbackCategory = "bug" | "ux" | "visual" | "rules" | "validation" | "scope";
export type FeedbackDecision = "fix_now" | "defer" | "reject";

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
  | {
      type: "artifact.created";
      id: string;
      runId: string;
      artifactId: string;
      kind: ArtifactKind;
      path: string;
      name: string;
      source: ArtifactSource;
      sha256: string;
      sizeBytes: number;
      timestamp: number;
    }
  | {
      type: "validation.started";
      id: string;
      runId: string;
      validationId: string;
      kind: ValidationKind;
      targetId: string;
      targetType: ValidationTargetType;
      timestamp: number;
    }
  | {
      type: "validation.finished";
      id: string;
      runId: string;
      validationId: string;
      status: ValidationStatus;
      summary: string;
      evidenceIds: string[];
      timestamp: number;
    }
  | {
      type: "evidence.created";
      id: string;
      runId: string;
      evidenceId: string;
      kind: EvidenceKind;
      title: string;
      summary: string;
      artifactId?: string;
      path?: string;
      data?: unknown;
      timestamp: number;
    }
  | {
      type: "evidence.attached";
      id: string;
      runId: string;
      evidenceId: string;
      targetId: string;
      targetType: EvidenceTargetType;
      timestamp: number;
    }
  | {
      type: "feedback.received";
      id: string;
      runId: string;
      feedbackId: string;
      source: FeedbackSource;
      targetId?: string;
      summary: string;
      severity: FeedbackSeverity;
      evidenceIds: string[];
      timestamp: number;
    }
  | {
      type: "feedback.triaged";
      id: string;
      runId: string;
      feedbackId: string;
      category: FeedbackCategory;
      decision: FeedbackDecision;
      reason: string;
      timestamp: number;
    }
  | {
      type: "feedback.regression_added";
      id: string;
      runId: string;
      feedbackId: string;
      testName: string;
      file: string;
      validationId: string;
      evidenceIds: string[];
      timestamp: number;
    }
  | {
      type: "feedback.closed";
      id: string;
      runId: string;
      feedbackId: string;
      resolution: string;
      fixCommitHash?: string;
      timestamp: number;
    }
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
  "artifact.created",
  "validation.started",
  "validation.finished",
  "evidence.created",
  "feedback.received",
  "feedback.triaged",
  "feedback.regression_added",
  "feedback.closed",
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
      assertRequired(event.claimId, "claimId");
      return;
    case "artifact.created":
      assertRequired(event.artifactId, "artifactId");
      assertRequired(event.path, "path");
      assertRequired(event.name, "name");
      assertRequired(event.sha256, "sha256");
      if (typeof event.sizeBytes !== "number") throw new Error("AgentEvent.sizeBytes must be a number");
      return;
    case "validation.started":
      assertRequired(event.validationId, "validationId");
      assertRequired(event.targetId, "targetId");
      return;
    case "validation.finished":
      assertRequired(event.validationId, "validationId");
      if (!Array.isArray(event.evidenceIds)) throw new Error("AgentEvent.evidenceIds must be an array");
      return;
    case "evidence.created":
      assertRequired(event.evidenceId, "evidenceId");
      assertRequired(event.title, "title");
      return;
    case "evidence.attached":
      assertRequired(event.evidenceId, "evidenceId");
      if ("targetId" in event) {
        assertRequired(event.targetId, "targetId");
      } else {
        assertRequired(event.claimId, "claimId");
      }
      return;
    case "feedback.received":
    case "feedback.triaged":
    case "feedback.regression_added":
    case "feedback.closed":
      assertRequired(event.feedbackId, "feedbackId");
      if (event.type === "feedback.regression_added") {
        assertRequired(event.testName, "testName");
        assertRequired(event.file, "file");
        assertRequired(event.validationId, "validationId");
        if (!Array.isArray(event.evidenceIds)) throw new Error("AgentEvent.evidenceIds must be an array");
      }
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


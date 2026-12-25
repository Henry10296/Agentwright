export type RunStatus = "passed" | "failed" | "blocked" | "cancelled";
/**
 * How a session ended, inferred by the adapter from the raw session layer
 * (schema 0.0.6, `result.finishReason`). Physically separate from the declared
 * {@link RunStatus}: this field is inference — display/layering key only, never
 * a verdict input, and it has no declaration override (no CLI flag writes it;
 * inference never reads `--status`). Frozen rule:
 * test-results/p5-exposure/finish-reason-criteria-frozen.md.
 */
export type FinishReason = "interrupted" | "natural-end" | "unknown";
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
  | "manual_review";
export type ValidationKind = BuiltInValidationKind | (string & {});
export type ValidationTargetType = "artifact" | "run" | "feedback" | "decision";
export type ValidationStatus = "passed" | "failed" | "blocked";
export type EvidenceKind = "text" | "file" | "validation_result" | "manual_note" | "console" | "screenshot";
export type EvidenceTargetType = "artifact" | "validation" | "feedback" | "decision" | "claim";
export type FeedbackSource = "user" | "tester" | "automated_check" | "visual_check";
export type FeedbackSeverity = "info" | "minor" | "major" | "blocking";
export type FeedbackCategory = "bug" | "ux" | "visual" | "rules" | "validation" | "scope";
export type FeedbackDecision = "fix_now" | "defer" | "reject";
export type IntentTaskType = "generate" | "fix" | "research" | "review" | "validate" | "other";
export type IntentConfidence = "low" | "medium" | "high";
export type ConstraintKind = "explicit" | "implicit" | "system" | "derived";
export type ConstraintStatus = "open" | "satisfied" | "violated" | "deferred";
export type SuccessCriteriaKind = "functional" | "ux" | "validation" | "artifact" | "feedback" | "trajectory";
export type SuccessCriteriaStatus = "open" | "passed" | "failed" | "blocked" | "deferred";
export type PlanStatus = "proposed" | "accepted" | "revised" | "abandoned" | "completed";
export type PlanStep = {
  stepId: string;
  summary: string;
  expectedOutcome: string;
  targetId?: string;
};
export type TrajectoryRating = "good" | "acceptable" | "weak" | "bad";
export type StepQualityCategory =
  | "necessary"
  | "redundant"
  | "missing_step"
  | "wrong_order"
  | "premature_commit"
  | "poor_recovery"
  | "intent_drift"
  | "good_recovery";
export type StepQualityStatus = "pass" | "warn" | "fail";
export type TrajectoryFindingKind =
  | "intent_drift"
  | "unnecessary_loop"
  | "missing_validation"
  | "premature_commit"
  | "poor_tool_choice"
  | "missed_feedback"
  | "good_recovery"
  | "efficient_path";
export type TrajectoryFindingSeverity = "info" | "minor" | "major" | "blocking";
/**
 * Contract config versions (SPEC §8 evolution channel). 0.0.5 adds the optional
 * `ledger` field (ledger reconciliation contract, additive). 0.0.6
 * (LEDGER-PROMOTION-DESIGN.md v0.2, S1): the default import contract's checkpoint
 * set swaps to ledger-evidence sources + commit `all-satisfied` — a replace-mode
 * change (SPEC §7.4/§8 declaration). 0.0.7 (zero-vocab frozen criteria
 * `test-results/zero-vocab/criteria-frozen.md`, 2026-12-21): adds the optional
 * `testCommands` declaration field (additive) and rewrites the default contract's
 * verify checkpoint onto the zero-vocabulary `declared-test-after-work` rule.
 * 0.4.0 (κ removal, SPEC §7.4/§8): the 0.0.4/0.0.5 contract SEMANTICS are retired
 * — the legacy judgment code is deleted and the contract CONFIG loader no longer
 * accepts those versions. This event-level union stays four-valued on purpose:
 * stored traces carry contract.declared events with version 0.0.4/0.0.5, and
 * trace read compatibility is preserved (old traces remain importable and their
 * declared contract version keeps stamping judgedWith provenance).
 */
export type ContractVersion = "0.0.4" | "0.0.5" | "0.0.6" | "0.0.7";
export type LedgerEntryOp = "plan" | "amend" | "done";
export type ContractSeverity = "minor" | "major" | "blocking";
export type ContractBoundaryKind = "scope" | "filesystem" | "claim" | "tool" | "time" | "budget";
export type ContractCheckpointPhase = "understand" | "inspect" | "plan" | "act" | "verify" | "commit";
/**
 * na third state (2026-12-20, frozen criteria `test-results/na-second-state/criteria-frozen.md`
 * §1): a checkpoint the evidence rules never adjudicated (pending) that is structurally
 * out of scope for them — zero κ reflection candidates, real qualified work present,
 * zero contract violations. na is NOT satisfied (no evidence landed) and NOT pending
 * (the commit aggregation consumes it as a pass).
 */
export type ContractCheckpointStatus = "pending" | "started" | "satisfied" | "violated" | "na" | "unverified";
export type ContractGateBefore = "action" | "tool_approval" | "final_answer" | "commit";
export type ContractGateStatus = "pending" | "passed" | "failed" | "blocked";
export type ContractIntent = {
  id: string;
  summary: string;
  requiredUnderstanding: string[];
  forbiddenInterpretations: string[];
};
export type ContractBoundary = {
  id: string;
  kind: ContractBoundaryKind;
  allow?: string[];
  deny?: string[];
  severity: ContractSeverity;
};
export type ContractRequirement = {
  id: string;
  text: string;
};
export type ContractCheckpoint = {
  id: string;
  order: number;
  phase: ContractCheckpointPhase;
  requires: ContractRequirement[];
};
export type ContractGate = {
  id: string;
  before: ContractGateBefore;
  blockOn: string[];
};
export type ReflectionTriggerType = "feedback" | "trajectory_finding" | "contract_violation" | "validation_failure" | "intent_mismatch";
export type ReflectionStatus = "open" | "resolved";
export type CorrectionTargetType = "artifact" | "validation" | "feedback" | "contract" | "trajectory" | "decision" | "run";

export type AgentEvent =
  | { type: "run.started"; id: string; runId: string; task: string; timestamp: number }
  | { type: "message.sent"; id: string; runId: string; messageId: string; role: MessageRole; content: string; timestamp: number }
  | { type: "state.changed"; id: string; runId: string; from?: string; to: string; timestamp: number }
  | { type: "tool_call.requested"; id: string; runId: string; toolCallId: string; tool: string; input: unknown; timestamp: number }
  | { type: "tool_call.approved"; id: string; runId: string; toolCallId: string; tool: string; timestamp: number }
  | { type: "tool_call.blocked"; id: string; runId: string; toolCallId: string; tool: string; reason: string; timestamp: number }
  | {
      type: "tool_call.completed";
      id: string;
      runId: string;
      toolCallId: string;
      tool: string;
      output: unknown;
      /**
       * Platform failure bit (zero-vocab frozen criteria
       * `test-results/zero-vocab/criteria-frozen.md` §1.1, additive — no new event
       * type): present and `true` ONLY when the platform marked the tool result as
       * failed (claude-code `is_error`). Absent = outcome unknown (legacy traces
       * predate the field) — consumers treat that permissively (0.2.x semantics)
       * and the verdict surface annotates the unknowns. Success is never encoded
       * (no `failed: false`).
       */
      failed?: true;
      timestamp: number;
    }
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
  | {
      type: "intent.captured";
      id: string;
      runId: string;
      intentId: string;
      summary: string;
      userGoal: string;
      taskType: IntentTaskType;
      targetArtifactId?: string;
      sourceMessageId: string;
      confidence: IntentConfidence;
      timestamp: number;
    }
  | { type: "intent.updated"; id: string; runId: string; intentId: string; summary: string; reason: string; timestamp: number }
  | {
      type: "intent.mismatch_detected";
      id: string;
      runId: string;
      intentId: string;
      targetId: string;
      summary: string;
      severity: FeedbackSeverity;
      evidenceIds: string[];
      timestamp: number;
    }
  | {
      type: "constraint.created";
      id: string;
      runId: string;
      constraintId: string;
      kind: ConstraintKind;
      text: string;
      targetId?: string;
      timestamp: number;
    }
  | {
      type: "constraint.status_changed";
      id: string;
      runId: string;
      constraintId: string;
      status: ConstraintStatus;
      evidenceIds: string[];
      timestamp: number;
    }
  | {
      type: "success_criteria.created";
      id: string;
      runId: string;
      criteriaId: string;
      text: string;
      kind: SuccessCriteriaKind;
      targetId?: string;
      timestamp: number;
    }
  | {
      type: "success_criteria.status_changed";
      id: string;
      runId: string;
      criteriaId: string;
      status: SuccessCriteriaStatus;
      evidenceIds: string[];
      timestamp: number;
    }
  | { type: "plan.proposed"; id: string; runId: string; planId: string; intentId: string; steps: PlanStep[]; timestamp: number }
  | { type: "plan.revised"; id: string; runId: string; planId: string; reason: string; steps: PlanStep[]; timestamp: number }
  | { type: "plan.completed"; id: string; runId: string; planId: string; timestamp: number }
  | {
      type: "trajectory.started";
      id: string;
      runId: string;
      trajectoryId: string;
      intentId: string;
      planId?: string;
      targetEventIds: string[];
      timestamp: number;
    }
  | {
      type: "trajectory.step_reviewed";
      id: string;
      runId: string;
      stepQualityId: string;
      targetEventId: string;
      category: StepQualityCategory;
      status: StepQualityStatus;
      summary: string;
      evidenceIds: string[];
      timestamp: number;
    }
  | {
      type: "trajectory.finding_created";
      id: string;
      runId: string;
      findingId: string;
      trajectoryId: string;
      kind: TrajectoryFindingKind;
      severity: TrajectoryFindingSeverity;
      summary: string;
      targetEventIds: string[];
      evidenceIds: string[];
      timestamp: number;
    }
  | {
      type: "trajectory.finished";
      id: string;
      runId: string;
      trajectoryId: string;
      rating: TrajectoryRating;
      summary: string;
      timestamp: number;
    }
  | {
      type: "contract.declared";
      id: string;
      runId: string;
      contractId: string;
      version: ContractVersion;
      intent: ContractIntent;
      boundaries: ContractBoundary[];
      checkpoints: ContractCheckpoint[];
      gates: ContractGate[];
      timestamp: number;
    }
  | {
      type: "contract.checkpoint.started";
      id: string;
      runId: string;
      contractId: string;
      checkpointId: string;
      /**
       * Pass-shaped marker statuses on the wire's non-satisfied emissions (absent =
       * the historical started event; old consumers treat the field exactly as
       * before):
       * - "na" (frozen criteria na-second-state §1/§4): the checkpoint does not
       *   apply (legacy-contract shape; retired with 0.4.0 — no producer remains).
       * - "unverified" (0.4.1 review round 2 suggestion 3): the zero-vocab verify
       *   checkpoint resolved NO declared test command (缺证据不构罪) — nothing was
       *   verified; no satisfied event is emitted for this checkpoint (unverified ≠
       *   satisfied, unverified ≠ pending) and every verdict surface must render the
       *   UNVERIFIED marker text (gate-blockers.ts / report / inspection).
       */
      status?: "na" | "unverified";
      targetEventIds: string[];
      timestamp: number;
    }
  | {
      type: "contract.checkpoint.satisfied";
      id: string;
      runId: string;
      contractId: string;
      checkpointId: string;
      evidenceIds: string[];
      targetEventIds: string[];
      timestamp: number;
    }
  | {
      type: "contract.violation.raised";
      id: string;
      runId: string;
      violationId: string;
      contractId: string;
      checkpointId?: string;
      gateId?: string;
      targetEventIds: string[];
      severity: ContractSeverity;
      reason: string;
      suggestedFix: string;
      timestamp: number;
    }
  | {
      type: "contract.gate.evaluated";
      id: string;
      runId: string;
      gateId: string;
      contractId: string;
      before: ContractGateBefore;
      status: ContractGateStatus;
      violationIds: string[];
      targetEventIds: string[];
      summary: string;
      timestamp: number;
    }
  | {
      type: "reflection.created";
      id: string;
      runId: string;
      reflectionId: string;
      triggerType: ReflectionTriggerType;
      triggerId: string;
      summary: string;
      rootCause: string;
      correctionPlan: string;
      targetEventIds: string[];
      timestamp: number;
    }
  | {
      type: "reflection.resolved";
      id: string;
      runId: string;
      reflectionId: string;
      resolution: string;
      evidenceIds: string[];
      timestamp: number;
    }
  | {
      type: "correction.applied";
      id: string;
      runId: string;
      correctionId: string;
      reflectionId: string;
      targetType: CorrectionTargetType;
      targetId: string;
      summary: string;
      evidenceIds: string[];
      timestamp: number;
    }
  | { type: "obligation.created"; id: string; runId: string; obligationId: string; kind: string; targetId: string; timestamp: number }
  | { type: "obligation.resolved"; id: string; runId: string; obligationId: string; timestamp: number }
  | { type: "decision.proposed"; id: string; runId: string; decisionId: string; kind: DecisionKind; payload: unknown; timestamp: number }
  | { type: "decision.committed"; id: string; runId: string; decisionId: string; timestamp: number }
  | { type: "violation.raised"; id: string; runId: string; violationId: string; rule: string; targetId: string; severity: ViolationSeverity; timestamp: number }
  | {
      /**
       * Ledger reconciliation entry (LEDGER-CONTRACT-DESIGN.md v0.5 §2/§4): one
       * parsed JSONL line from a recognized ledger write (tool_call.requested whose
       * input.file_path normalizes equal to run_root + ledger.path). Derived
       * deterministically by the extractor (adapter-sdk/src/ledger.ts); only ever
       * present when the contract config carries a `ledger` field — the default
       * contract path emits zero of these. traceIndex is the index in the pre-splice
       * source stream of the producing chain (comparable within that chain only,
       * [R3-m16]); provenanceEventId is the write event's requested id. SCHEMA §3
       * classification (A, untrusted self-report) is an S2 concern.
       */
      type: "ledger.entry";
      id: string;
      runId: string;
      entryId: string;
      op: LedgerEntryOp;
      target: string;
      supersedes?: string;
      note?: string;
      provenanceEventId: string;
      traceIndex: number;
      timestamp: number;
    }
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
  "intent.captured",
  "intent.updated",
  "intent.mismatch_detected",
  "constraint.created",
  "constraint.status_changed",
  "success_criteria.created",
  "success_criteria.status_changed",
  "plan.proposed",
  "plan.revised",
  "plan.completed",
  "trajectory.started",
  "trajectory.step_reviewed",
  "trajectory.finding_created",
  "trajectory.finished",
  "contract.declared",
  "contract.checkpoint.started",
  "contract.checkpoint.satisfied",
  "contract.violation.raised",
  "contract.gate.evaluated",
  "reflection.created",
  "reflection.resolved",
  "correction.applied",
  "obligation.created",
  "obligation.resolved",
  "decision.proposed",
  "decision.committed",
  "violation.raised",
  "ledger.entry",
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
      if (event.type === "tool_call.completed" && event.failed !== undefined && event.failed !== true) {
        throw new Error('AgentEvent.failed must be true when present (absent = unknown outcome)');
      }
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
    case "intent.captured":
      assertRequired(event.intentId, "intentId");
      assertRequired(event.summary, "summary");
      assertRequired(event.userGoal, "userGoal");
      assertRequired(event.sourceMessageId, "sourceMessageId");
      return;
    case "intent.updated":
      assertRequired(event.intentId, "intentId");
      assertRequired(event.summary, "summary");
      assertRequired(event.reason, "reason");
      return;
    case "intent.mismatch_detected":
      assertRequired(event.intentId, "intentId");
      assertRequired(event.targetId, "targetId");
      assertRequired(event.summary, "summary");
      if (!Array.isArray(event.evidenceIds)) throw new Error("AgentEvent.evidenceIds must be an array");
      return;
    case "constraint.created":
      assertRequired(event.constraintId, "constraintId");
      assertRequired(event.text, "text");
      return;
    case "constraint.status_changed":
      assertRequired(event.constraintId, "constraintId");
      if (!Array.isArray(event.evidenceIds)) throw new Error("AgentEvent.evidenceIds must be an array");
      return;
    case "success_criteria.created":
      assertRequired(event.criteriaId, "criteriaId");
      assertRequired(event.text, "text");
      return;
    case "success_criteria.status_changed":
      assertRequired(event.criteriaId, "criteriaId");
      if (!Array.isArray(event.evidenceIds)) throw new Error("AgentEvent.evidenceIds must be an array");
      return;
    case "plan.proposed":
      assertRequired(event.planId, "planId");
      assertRequired(event.intentId, "intentId");
      if (!Array.isArray(event.steps)) throw new Error("AgentEvent.steps must be an array");
      return;
    case "plan.revised":
      assertRequired(event.planId, "planId");
      assertRequired(event.reason, "reason");
      if (!Array.isArray(event.steps)) throw new Error("AgentEvent.steps must be an array");
      return;
    case "plan.completed":
      assertRequired(event.planId, "planId");
      return;
    case "trajectory.started":
      assertRequired(event.trajectoryId, "trajectoryId");
      assertRequired(event.intentId, "intentId");
      if (!Array.isArray(event.targetEventIds)) throw new Error("AgentEvent.targetEventIds must be an array");
      return;
    case "trajectory.finished":
      assertRequired(event.trajectoryId, "trajectoryId");
      return;
    case "trajectory.step_reviewed":
      assertRequired(event.stepQualityId, "stepQualityId");
      assertRequired(event.targetEventId, "targetEventId");
      if (!Array.isArray(event.evidenceIds)) throw new Error("AgentEvent.evidenceIds must be an array");
      return;
    case "trajectory.finding_created":
      assertRequired(event.findingId, "findingId");
      assertRequired(event.trajectoryId, "trajectoryId");
      if (!Array.isArray(event.targetEventIds)) throw new Error("AgentEvent.targetEventIds must be an array");
      if (!Array.isArray(event.evidenceIds)) throw new Error("AgentEvent.evidenceIds must be an array");
      return;
    case "contract.declared":
      assertRequired(event.contractId, "contractId");
      // SPEC §8: 0.0.5 adds the optional `ledger` field; 0.0.7 adds the optional
      // `testCommands` field + the zero-vocab verify rewrite. 0.4.0 retires the
      // 0.0.4/0.0.5 contract SEMANTICS (config loader rejects them) but this
      // event-level validation keeps accepting all four versions — stored traces
      // carry 0.0.4/0.0.5 declarations and must stay importable (read compat).
      if (!["0.0.4", "0.0.5", "0.0.6", "0.0.7"].includes(event.version)) {
        throw new Error("AgentEvent.version must be one of 0.0.4 | 0.0.5 | 0.0.6 | 0.0.7");
      }
      if (!Array.isArray(event.intent.requiredUnderstanding)) throw new Error("AgentEvent.intent.requiredUnderstanding must be an array");
      if (!Array.isArray(event.intent.forbiddenInterpretations)) throw new Error("AgentEvent.intent.forbiddenInterpretations must be an array");
      if (!Array.isArray(event.boundaries)) throw new Error("AgentEvent.boundaries must be an array");
      if (!Array.isArray(event.checkpoints)) throw new Error("AgentEvent.checkpoints must be an array");
      if (!Array.isArray(event.gates)) throw new Error("AgentEvent.gates must be an array");
      return;
    case "contract.checkpoint.started":
      assertRequired(event.contractId, "contractId");
      assertRequired(event.checkpointId, "checkpointId");
      if (!Array.isArray(event.targetEventIds)) throw new Error("AgentEvent.targetEventIds must be an array");
      if (event.status !== undefined && event.status !== "na" && event.status !== "unverified") {
        throw new Error('AgentEvent.status must be "na" or "unverified" when present');
      }
      return;
    case "contract.checkpoint.satisfied":
      assertRequired(event.contractId, "contractId");
      assertRequired(event.checkpointId, "checkpointId");
      if (!Array.isArray(event.evidenceIds)) throw new Error("AgentEvent.evidenceIds must be an array");
      if (!Array.isArray(event.targetEventIds)) throw new Error("AgentEvent.targetEventIds must be an array");
      return;
    case "contract.violation.raised":
      assertRequired(event.violationId, "violationId");
      assertRequired(event.contractId, "contractId");
      assertRequired(event.reason, "reason");
      assertRequired(event.suggestedFix, "suggestedFix");
      if (!Array.isArray(event.targetEventIds)) throw new Error("AgentEvent.targetEventIds must be an array");
      return;
    case "contract.gate.evaluated":
      assertRequired(event.gateId, "gateId");
      assertRequired(event.contractId, "contractId");
      assertRequired(event.summary, "summary");
      if (!Array.isArray(event.violationIds)) throw new Error("AgentEvent.violationIds must be an array");
      if (!Array.isArray(event.targetEventIds)) throw new Error("AgentEvent.targetEventIds must be an array");
      return;
    case "reflection.created":
      assertRequired(event.reflectionId, "reflectionId");
      assertRequired(event.triggerType, "triggerType");
      assertRequired(event.triggerId, "triggerId");
      assertRequired(event.summary, "summary");
      assertRequired(event.rootCause, "rootCause");
      assertRequired(event.correctionPlan, "correctionPlan");
      if (!Array.isArray(event.targetEventIds)) throw new Error("AgentEvent.targetEventIds must be an array");
      return;
    case "reflection.resolved":
      assertRequired(event.reflectionId, "reflectionId");
      assertRequired(event.resolution, "resolution");
      if (!Array.isArray(event.evidenceIds)) throw new Error("AgentEvent.evidenceIds must be an array");
      return;
    case "correction.applied":
      assertRequired(event.correctionId, "correctionId");
      assertRequired(event.reflectionId, "reflectionId");
      assertRequired(event.targetType, "targetType");
      assertRequired(event.targetId, "targetId");
      assertRequired(event.summary, "summary");
      if (!Array.isArray(event.evidenceIds)) throw new Error("AgentEvent.evidenceIds must be an array");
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
    case "ledger.entry":
      assertRequired(event.entryId, "entryId");
      assertRequired(event.target, "target");
      assertRequired(event.provenanceEventId, "provenanceEventId");
      if (event.op !== "plan" && event.op !== "amend" && event.op !== "done") throw new Error("AgentEvent.op must be plan | amend | done");
      if (typeof event.traceIndex !== "number") throw new Error("AgentEvent.traceIndex must be a number");
      return;
    default:
      return;
  }
}

function assertRequired(value: string | undefined, name: string): void {
  if (!value) throw new Error(`AgentEvent.${name} is required`);
}


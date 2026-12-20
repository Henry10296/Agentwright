import type {
  AgentEvent,
  ArtifactKind,
  ArtifactSource,
  ContractBoundary,
  ContractCheckpoint,
  ContractCheckpointPhase,
  ContractCheckpointStatus,
  ContractGate,
  ContractGateBefore,
  ContractGateStatus,
  ContractIntent,
  ContractSeverity,
  ContractVersion,
  CorrectionTargetType,
  DecisionKind,
  EvidenceKind,
  EvidenceTargetType,
  FeedbackCategory,
  FeedbackDecision,
  FeedbackSeverity,
  FeedbackSource,
  ConstraintKind,
  ConstraintStatus,
  IntentConfidence,
  IntentTaskType,
  MessageRole,
  PlanStatus,
  PlanStep,
  ReflectionStatus,
  ReflectionTriggerType,
  RunStatus,
  SuccessCriteriaKind,
  SuccessCriteriaStatus,
  StepQualityCategory,
  StepQualityStatus,
  TrajectoryFindingKind,
  TrajectoryFindingSeverity,
  TrajectoryRating,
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
  | "intent"
  | "constraint"
  | "success_criteria"
  | "plan"
  | "trajectory"
  | "step_quality"
  | "trajectory_finding"
  | "contract"
  | "contract_checkpoint"
  | "contract_gate"
  | "contract_violation"
  | "reflection"
  | "correction"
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

export type IntentNode = {
  role: "intent";
  id: string;
  summary: string;
  userGoal: string;
  taskType: IntentTaskType;
  targetArtifactId?: string;
  sourceMessageId: string;
  confidence: IntentConfidence;
  status: "captured" | "updated" | "mismatch_detected";
  mismatch?: {
    targetId: string;
    summary: string;
    severity: FeedbackSeverity;
    evidenceIds: string[];
  };
};

export type ConstraintNode = {
  role: "constraint";
  id: string;
  kind: ConstraintKind;
  text: string;
  targetId?: string;
  status: ConstraintStatus;
  evidenceIds: string[];
};

export type SuccessCriteriaNode = {
  role: "success_criteria";
  id: string;
  text: string;
  kind: SuccessCriteriaKind;
  targetId?: string;
  status: SuccessCriteriaStatus;
  evidenceIds: string[];
};

export type PlanNode = {
  role: "plan";
  id: string;
  intentId?: string;
  steps: PlanStep[];
  status: PlanStatus;
  reason?: string;
};

export type TrajectoryNode = {
  role: "trajectory";
  id: string;
  intentId: string;
  planId?: string;
  targetEventIds: string[];
  status: "started" | "finished";
  rating?: TrajectoryRating;
  summary?: string;
  findingIds: string[];
};

export type StepQualityNode = {
  role: "step_quality";
  id: string;
  targetEventId: string;
  category: StepQualityCategory;
  status: StepQualityStatus;
  summary: string;
  evidenceIds: string[];
};

export type TrajectoryFindingNode = {
  role: "trajectory_finding";
  id: string;
  trajectoryId: string;
  kind: TrajectoryFindingKind;
  severity: TrajectoryFindingSeverity;
  summary: string;
  targetEventIds: string[];
  evidenceIds: string[];
};

export type ContractNode = {
  role: "contract";
  id: string;
  version: ContractVersion;
  intent: ContractIntent;
  boundaries: ContractBoundary[];
  checkpointIds: string[];
  gateIds: string[];
  violationIds: string[];
  status: "declared" | "satisfied" | "violated";
};

export type ContractCheckpointNode = {
  role: "contract_checkpoint";
  id: string;
  contractId: string;
  order: number;
  phase: ContractCheckpointPhase;
  requires: ContractCheckpoint["requires"];
  status: ContractCheckpointStatus;
  evidenceIds: string[];
  targetEventIds: string[];
};

export type ContractGateNode = {
  role: "contract_gate";
  id: string;
  contractId: string;
  before: ContractGateBefore;
  blockOn: string[];
  status: ContractGateStatus;
  violationIds: string[];
  targetEventIds: string[];
  summary?: string;
};

export type ContractViolationNode = {
  role: "contract_violation";
  id: string;
  contractId: string;
  checkpointId?: string;
  gateId?: string;
  severity: ContractSeverity;
  reason: string;
  suggestedFix: string;
  targetEventIds: string[];
};

export type ReflectionNode = {
  role: "reflection";
  id: string;
  triggerType: ReflectionTriggerType;
  triggerId: string;
  summary: string;
  rootCause: string;
  correctionPlan: string;
  targetEventIds: string[];
  status: ReflectionStatus;
  resolution?: string;
  evidenceIds: string[];
  correctionIds: string[];
};

export type CorrectionNode = {
  role: "correction";
  id: string;
  reflectionId: string;
  targetType: CorrectionTargetType;
  targetId: string;
  summary: string;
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
  intents: IntentNode[];
  constraints: ConstraintNode[];
  successCriteria: SuccessCriteriaNode[];
  plans: PlanNode[];
  trajectories: TrajectoryNode[];
  stepQuality: StepQualityNode[];
  trajectoryFindings: TrajectoryFindingNode[];
  contracts: ContractNode[];
  contractCheckpoints: ContractCheckpointNode[];
  contractGates: ContractGateNode[];
  contractViolations: ContractViolationNode[];
  reflections: ReflectionNode[];
  corrections: CorrectionNode[];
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
    intents: [],
    constraints: [],
    successCriteria: [],
    plans: [],
    trajectories: [],
    stepQuality: [],
    trajectoryFindings: [],
    contracts: [],
    contractCheckpoints: [],
    contractGates: [],
    contractViolations: [],
    reflections: [],
    corrections: [],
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
    case "intent.captured":
      dom.intents.push({
        role: "intent",
        id: event.intentId,
        summary: event.summary,
        userGoal: event.userGoal,
        taskType: event.taskType,
        targetArtifactId: event.targetArtifactId,
        sourceMessageId: event.sourceMessageId,
        confidence: event.confidence,
        status: "captured"
      });
      return dom;
    case "intent.updated":
      updateIntent(dom, event.intentId, (intent) => {
        intent.summary = event.summary;
        intent.status = "updated";
      });
      return dom;
    case "intent.mismatch_detected":
      updateIntent(dom, event.intentId, (intent) => {
        intent.status = "mismatch_detected";
        intent.mismatch = {
          targetId: event.targetId,
          summary: event.summary,
          severity: event.severity,
          evidenceIds: [...event.evidenceIds]
        };
      });
      return dom;
    case "constraint.created":
      dom.constraints.push({
        role: "constraint",
        id: event.constraintId,
        kind: event.kind,
        text: event.text,
        targetId: event.targetId,
        status: "open",
        evidenceIds: []
      });
      return dom;
    case "constraint.status_changed":
      updateConstraint(dom, event.constraintId, {
        status: event.status,
        evidenceIds: [...event.evidenceIds]
      });
      return dom;
    case "success_criteria.created":
      dom.successCriteria.push({
        role: "success_criteria",
        id: event.criteriaId,
        text: event.text,
        kind: event.kind,
        targetId: event.targetId,
        status: "open",
        evidenceIds: []
      });
      return dom;
    case "success_criteria.status_changed":
      updateSuccessCriteria(dom, event.criteriaId, {
        status: event.status,
        evidenceIds: [...event.evidenceIds]
      });
      return dom;
    case "plan.proposed":
      dom.plans.push({ role: "plan", id: event.planId, intentId: event.intentId, steps: [...event.steps], status: "proposed" });
      return dom;
    case "plan.revised":
      updatePlan(dom, event.planId, {
        steps: [...event.steps],
        status: "revised",
        reason: event.reason
      });
      return dom;
    case "plan.completed":
      updatePlan(dom, event.planId, { status: "completed" });
      return dom;
    case "trajectory.started":
      dom.trajectories.push({
        role: "trajectory",
        id: event.trajectoryId,
        intentId: event.intentId,
        planId: event.planId,
        targetEventIds: [...event.targetEventIds],
        status: "started",
        findingIds: []
      });
      return dom;
    case "trajectory.step_reviewed":
      dom.stepQuality.push({
        role: "step_quality",
        id: event.stepQualityId,
        targetEventId: event.targetEventId,
        category: event.category,
        status: event.status,
        summary: event.summary,
        evidenceIds: [...event.evidenceIds]
      });
      return dom;
    case "trajectory.finding_created":
      dom.trajectoryFindings.push({
        role: "trajectory_finding",
        id: event.findingId,
        trajectoryId: event.trajectoryId,
        kind: event.kind,
        severity: event.severity,
        summary: event.summary,
        targetEventIds: [...event.targetEventIds],
        evidenceIds: [...event.evidenceIds]
      });
      updateTrajectory(dom, event.trajectoryId, (trajectory) => {
        if (!trajectory.findingIds.includes(event.findingId)) trajectory.findingIds.push(event.findingId);
      });
      return dom;
    case "trajectory.finished":
      updateTrajectory(dom, event.trajectoryId, (trajectory) => {
        trajectory.status = "finished";
        trajectory.rating = event.rating;
        trajectory.summary = event.summary;
      });
      return dom;
    case "contract.declared":
      dom.contracts.push({
        role: "contract",
        id: event.contractId,
        version: event.version,
        intent: structuredClone(event.intent),
        boundaries: structuredClone(event.boundaries),
        checkpointIds: event.checkpoints.map((checkpoint) => checkpoint.id),
        gateIds: event.gates.map((gate) => gate.id),
        violationIds: [],
        status: "declared"
      });
      for (const checkpoint of event.checkpoints) {
        dom.contractCheckpoints.push({
          role: "contract_checkpoint",
          id: checkpoint.id,
          contractId: event.contractId,
          order: checkpoint.order,
          phase: checkpoint.phase,
          requires: structuredClone(checkpoint.requires),
          status: "pending",
          evidenceIds: [],
          targetEventIds: []
        });
      }
      for (const gate of event.gates) {
        dom.contractGates.push({
          role: "contract_gate",
          id: gate.id,
          contractId: event.contractId,
          before: gate.before,
          blockOn: [...gate.blockOn],
          status: "pending",
          violationIds: [],
          targetEventIds: []
        });
      }
      return dom;
    case "contract.checkpoint.started":
      // status "na" (frozen criteria na-second-state §1): the wire's not-applicable
      // emission — the checkpoint keeps na, never satisfied, and commit aggregation
      // consumes it as a pass (gate-blockers.ts). Absent = the historical started.
      updateContractCheckpoint(dom, event.checkpointId, {
        status: event.status ?? "started",
        targetEventIds: [...event.targetEventIds]
      });
      return dom;
    case "contract.checkpoint.satisfied":
      updateContractCheckpoint(dom, event.checkpointId, {
        status: "satisfied",
        evidenceIds: [...event.evidenceIds],
        targetEventIds: [...event.targetEventIds]
      });
      refreshContractStatus(dom, event.contractId);
      return dom;
    case "contract.violation.raised":
      dom.contractViolations.push({
        role: "contract_violation",
        id: event.violationId,
        contractId: event.contractId,
        checkpointId: event.checkpointId,
        gateId: event.gateId,
        severity: event.severity,
        reason: event.reason,
        suggestedFix: event.suggestedFix,
        targetEventIds: [...event.targetEventIds]
      });
      updateContract(dom, event.contractId, (contract) => {
        if (!contract.violationIds.includes(event.violationId)) contract.violationIds.push(event.violationId);
        if (event.severity === "major" || event.severity === "blocking") contract.status = "violated";
      });
      if (event.checkpointId) {
        updateContractCheckpoint(dom, event.checkpointId, { status: "violated", targetEventIds: [...event.targetEventIds] });
      }
      if (event.gateId) {
        updateContractGate(dom, event.gateId, (gate) => {
          if (!gate.violationIds.includes(event.violationId)) gate.violationIds.push(event.violationId);
          gate.status = event.severity === "blocking" ? "blocked" : "failed";
          gate.targetEventIds = [...event.targetEventIds];
        });
      }
      return dom;
    case "contract.gate.evaluated":
      updateContractGate(dom, event.gateId, (gate) => {
        gate.status = event.status;
        gate.violationIds = [...event.violationIds];
        gate.targetEventIds = [...event.targetEventIds];
        gate.summary = event.summary;
      });
      refreshContractStatus(dom, event.contractId);
      return dom;
    case "reflection.created":
      dom.reflections.push({
        role: "reflection",
        id: event.reflectionId,
        triggerType: event.triggerType,
        triggerId: event.triggerId,
        summary: event.summary,
        rootCause: event.rootCause,
        correctionPlan: event.correctionPlan,
        targetEventIds: [...event.targetEventIds],
        status: "open",
        evidenceIds: [],
        correctionIds: []
      });
      return dom;
    case "reflection.resolved":
      updateReflection(dom, event.reflectionId, (reflection) => {
        reflection.status = "resolved";
        reflection.resolution = event.resolution;
        reflection.evidenceIds = [...event.evidenceIds];
      });
      return dom;
    case "correction.applied":
      dom.corrections.push({
        role: "correction",
        id: event.correctionId,
        reflectionId: event.reflectionId,
        targetType: event.targetType,
        targetId: event.targetId,
        summary: event.summary,
        evidenceIds: [...event.evidenceIds]
      });
      updateReflection(dom, event.reflectionId, (reflection) => {
        if (!reflection.correctionIds.includes(event.correctionId)) reflection.correctionIds.push(event.correctionId);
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
    case "ledger.entry":
      // No DOM node in S1: ledger entries are evaluation-side evidence (the ledger
      // contract rules read them from the trace graph), not a projected record.
      // Record projection lands with the S2 SPEC-first hunk if ever needed.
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

function updateIntent(dom: AgentDOM, id: string, update: (intent: IntentNode) => void): void {
  const node = dom.intents.find((intent) => intent.id === id);
  if (!node) throw new Error(`Intent not found: ${id}`);
  update(node);
}

function updateConstraint(dom: AgentDOM, id: string, patch: Partial<ConstraintNode>): void {
  const node = dom.constraints.find((constraint) => constraint.id === id);
  if (!node) throw new Error(`Constraint not found: ${id}`);
  Object.assign(node, patch);
}

function updateSuccessCriteria(dom: AgentDOM, id: string, patch: Partial<SuccessCriteriaNode>): void {
  const node = dom.successCriteria.find((criteria) => criteria.id === id);
  if (!node) throw new Error(`Success criteria not found: ${id}`);
  Object.assign(node, patch);
}

function updatePlan(dom: AgentDOM, id: string, patch: Partial<PlanNode>): void {
  const node = dom.plans.find((plan) => plan.id === id);
  if (!node) throw new Error(`Plan not found: ${id}`);
  Object.assign(node, patch);
}

function updateTrajectory(dom: AgentDOM, id: string, update: (trajectory: TrajectoryNode) => void): void {
  let node = dom.trajectories.find((trajectory) => trajectory.id === id);
  if (!node) {
    node = { role: "trajectory", id, intentId: "unknown", targetEventIds: [], status: "started", findingIds: [] };
    dom.trajectories.push(node);
  }
  update(node);
}

function updateContract(dom: AgentDOM, id: string, update: (contract: ContractNode) => void): void {
  const node = dom.contracts.find((contract) => contract.id === id);
  if (!node) throw new Error(`Contract not found: ${id}`);
  update(node);
}

function updateContractCheckpoint(dom: AgentDOM, id: string, patch: Partial<ContractCheckpointNode>): void {
  const node = dom.contractCheckpoints.find((checkpoint) => checkpoint.id === id);
  if (!node) throw new Error(`Contract checkpoint not found: ${id}`);
  Object.assign(node, patch);
}

function updateContractGate(dom: AgentDOM, id: string, update: (gate: ContractGateNode) => void): void {
  const node = dom.contractGates.find((gate) => gate.id === id);
  if (!node) throw new Error(`Contract gate not found: ${id}`);
  update(node);
}

function updateReflection(dom: AgentDOM, id: string, update: (reflection: ReflectionNode) => void): void {
  const node = dom.reflections.find((reflection) => reflection.id === id);
  if (!node) throw new Error(`Reflection not found: ${id}`);
  update(node);
}

function refreshContractStatus(dom: AgentDOM, contractId: string): void {
  updateContract(dom, contractId, (contract) => {
    const hasMajorViolation = dom.contractViolations.some(
      (violation) => violation.contractId === contractId && (violation.severity === "major" || violation.severity === "blocking")
    );
    if (hasMajorViolation) {
      contract.status = "violated";
      return;
    }

    const checkpoints = dom.contractCheckpoints.filter((checkpoint) => checkpoint.contractId === contractId);
    const gates = dom.contractGates.filter((gate) => gate.contractId === contractId);
    const checkpointsSatisfied = checkpoints.length > 0 && checkpoints.every((checkpoint) => checkpoint.status === "satisfied");
    const gatesPassed = gates.length > 0 && gates.every((gate) => gate.status === "passed");
    contract.status = checkpointsSatisfied && gatesPassed ? "satisfied" : "declared";
  });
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


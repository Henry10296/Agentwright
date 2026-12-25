import type { AgentDOM } from "./agent-dom.js";
import type {
  AgentEvent,
  ArtifactKind,
  ArtifactSource,
  ContractBoundary,
  ContractCheckpoint,
  ContractGate,
  ContractGateBefore,
  ContractGateStatus,
  ContractIntent,
  ContractSeverity,
  ContractVersion,
  CorrectionTargetType,
  ConstraintKind,
  ConstraintStatus,
  EvidenceKind,
  FinishReason,
  FeedbackCategory,
  FeedbackDecision,
  FeedbackSeverity,
  FeedbackSource,
  IntentConfidence,
  IntentTaskType,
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
  ValidationTargetType
} from "./agent-event.js";

export type ExpectationRecord = {
  matcher: string;
  status: "passed" | "failed";
  attempts: number;
  error?: string;
  timestamp: number;
};

export type ActionRecord = {
  action: string;
  status: "requested" | "confirmed" | "failed" | "timed_out";
  targetId?: string;
  error?: string;
  timestamp: number;
};

export type ArtifactRecord = {
  artifactId: string;
  runId: string;
  kind: ArtifactKind;
  path: string;
  name: string;
  source: ArtifactSource;
  sha256: string;
  sizeBytes: number;
  createdAt: number;
};

export type ValidationRecord = {
  validationId: string;
  runId: string;
  kind: ValidationKind;
  targetId: string;
  targetType: ValidationTargetType;
  status: "running" | ValidationStatus;
  summary?: string;
  evidenceIds: string[];
  startedAt: number;
  finishedAt?: number;
};

export type EvidenceBundle = {
  evidenceId: string;
  runId: string;
  kind: EvidenceKind;
  title: string;
  summary: string;
  artifactId?: string;
  path?: string;
  data?: unknown;
  targets: Array<{ targetId: string; targetType: string }>;
  createdAt: number;
};

export type RegressionBinding = {
  testName: string;
  file: string;
  validationId: string;
  evidenceIds: string[];
  status: "passed" | "failed" | "blocked" | "unknown";
};

export type FeedbackRecord = {
  feedbackId: string;
  runId: string;
  source: FeedbackSource;
  targetId?: string;
  summary: string;
  severity: FeedbackSeverity;
  category?: FeedbackCategory;
  decision?: FeedbackDecision;
  reason?: string;
  regression?: RegressionBinding;
  resolution?: string;
  fixCommitHash?: string;
  status: "received" | "triaged" | "regression_added" | "closed";
  evidenceIds: string[];
  createdAt: number;
  updatedAt: number;
};

export type IntentRecord = {
  intentId: string;
  runId: string;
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
  createdAt: number;
  updatedAt: number;
};

export type ConstraintRecord = {
  constraintId: string;
  runId: string;
  kind: ConstraintKind;
  text: string;
  targetId?: string;
  status: ConstraintStatus;
  evidenceIds: string[];
  createdAt: number;
  updatedAt: number;
};

export type SuccessCriteriaRecord = {
  criteriaId: string;
  runId: string;
  text: string;
  kind: SuccessCriteriaKind;
  targetId?: string;
  status: SuccessCriteriaStatus;
  evidenceIds: string[];
  createdAt: number;
  updatedAt: number;
};

export type PlanRecord = {
  planId: string;
  runId: string;
  intentId?: string;
  steps: PlanStep[];
  status: PlanStatus;
  reason?: string;
  createdAt: number;
  updatedAt: number;
};

export type TrajectoryRecord = {
  trajectoryId: string;
  runId: string;
  intentId: string;
  planId?: string;
  targetEventIds: string[];
  findingIds: string[];
  rating?: TrajectoryRating;
  summary?: string;
  status: "started" | "finished";
  createdAt: number;
  updatedAt: number;
};

export type StepQualityRecord = {
  stepQualityId: string;
  runId: string;
  targetEventId: string;
  category: StepQualityCategory;
  status: StepQualityStatus;
  summary: string;
  evidenceIds: string[];
  createdAt: number;
};

export type TrajectoryFindingRecord = {
  findingId: string;
  runId: string;
  trajectoryId: string;
  kind: TrajectoryFindingKind;
  severity: TrajectoryFindingSeverity;
  summary: string;
  targetEventIds: string[];
  evidenceIds: string[];
  createdAt: number;
};

export type ContractRecord = {
  contractId: string;
  runId: string;
  version: ContractVersion;
  intent: ContractIntent;
  boundaries: ContractBoundary[];
  checkpointIds: string[];
  gateIds: string[];
  violationIds: string[];
  status: "declared" | "satisfied" | "violated";
  createdAt: number;
  updatedAt: number;
};

export type ContractCheckpointRecord = {
  checkpointId: string;
  runId: string;
  contractId: string;
  order: number;
  phase: ContractCheckpoint["phase"];
  requires: ContractCheckpoint["requires"];
  status: "pending" | "started" | "satisfied" | "violated" | "na" | "unverified";
  evidenceIds: string[];
  targetEventIds: string[];
  createdAt: number;
  updatedAt: number;
};

export type ContractGateRecord = {
  gateId: string;
  runId: string;
  contractId: string;
  before: ContractGateBefore;
  blockOn: string[];
  status: ContractGateStatus;
  violationIds: string[];
  targetEventIds: string[];
  summary?: string;
  createdAt: number;
  updatedAt: number;
};

export type ContractViolationRecord = {
  violationId: string;
  runId: string;
  contractId: string;
  checkpointId?: string;
  gateId?: string;
  severity: ContractSeverity;
  reason: string;
  suggestedFix: string;
  targetEventIds: string[];
  createdAt: number;
};

export type ReflectionRecord = {
  reflectionId: string;
  runId: string;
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
  createdAt: number;
  updatedAt: number;
};

export type CorrectionRecord = {
  correctionId: string;
  runId: string;
  reflectionId: string;
  targetType: CorrectionTargetType;
  targetId: string;
  summary: string;
  evidenceIds: string[];
  createdAt: number;
};

export type AgentTraceV001 = {
  schemaVersion: "0.0.1";
  runId: string;
  agent: { name: string; adapter: string };
  events: AgentEvent[];
  snapshots: AgentDOM[];
  expectations: ExpectationRecord[];
  actions: ActionRecord[];
  result: { status: RunStatus; error?: string };
};

export type AgentTraceV002 = {
  schemaVersion: "0.0.2";
  runId: string;
  agent: { name: string; adapter: string };
  events: AgentEvent[];
  snapshots: AgentDOM[];
  artifacts: ArtifactRecord[];
  validations: ValidationRecord[];
  evidence: EvidenceBundle[];
  feedback: FeedbackRecord[];
  expectations: ExpectationRecord[];
  actions: ActionRecord[];
  result: { status: RunStatus; summary: string; error?: string; blockerIds?: string[] };
};

export type AgentTraceV003 = Omit<AgentTraceV002, "schemaVersion"> & {
  schemaVersion: "0.0.3";
  intents: IntentRecord[];
  constraints: ConstraintRecord[];
  successCriteria: SuccessCriteriaRecord[];
  plans: PlanRecord[];
  trajectories: TrajectoryRecord[];
  stepQuality: StepQualityRecord[];
  trajectoryFindings: TrajectoryFindingRecord[];
};

export type AgentTraceV004 = Omit<AgentTraceV003, "schemaVersion"> & {
  schemaVersion: "0.0.4";
  contracts: ContractRecord[];
  contractCheckpoints: ContractCheckpointRecord[];
  contractGates: ContractGateRecord[];
  contractViolations: ContractViolationRecord[];
};

export type AgentTraceV005 = Omit<AgentTraceV004, "schemaVersion"> & {
  schemaVersion: "0.0.5";
  reflections: ReflectionRecord[];
  corrections: CorrectionRecord[];
};

/**
 * 0.0.6 (2026-12-02): optional `result.finishReason` — how the session ended,
 * inferred by the adapter from the raw layer (schema minor bump, optional-field
 * evolution per docs/SCHEMA.md §5). Declared-only `result.status` is untouched;
 * the field is inference (display/layering key, never a verdict input) and has
 * no declaration override. Frozen rule:
 * test-results/p5-exposure/finish-reason-criteria-frozen.md.
 */
export type AgentTraceV006 = Omit<AgentTraceV005, "schemaVersion" | "result"> & {
  schemaVersion: "0.0.6";
  result: AgentTraceV005["result"] & { finishReason?: FinishReason };
};

export type AgentTrace =
  | AgentTraceV001
  | AgentTraceV002
  | AgentTraceV003
  | AgentTraceV004
  | AgentTraceV005
  | AgentTraceV006;

export class TraceRecorder {
  private readonly expectations: ExpectationRecord[] = [];
  private readonly actions: ActionRecord[] = [];

  constructor(
    private readonly runId: string,
    private readonly agent: { name: string; adapter: string }
  ) {}

  recordExpectation(record: ExpectationRecord): void {
    this.expectations.push(structuredClone(record));
  }

  recordAction(record: ActionRecord): void {
    this.actions.push(structuredClone(record));
  }

  /**
   * Assemble the trace. `finishReason` (optional) is the adapter's raw-layer
   * inference of how the session ended — passed through by the import runner;
   * absent for live runs (the field stays not_provided, no fabrication).
   */
  createTrace(events: AgentEvent[], snapshot: AgentDOM, finishReason?: FinishReason): AgentTraceV006 {
    const finished = [...events].reverse().find((event) => event.type === "run.finished");
    const status = finished?.type === "run.finished" ? finished.status : "failed";
    const error = finished?.type === "run.finished" ? finished.error : "run_not_finished";
    const records = deriveTraceRecords(events);

    return {
      schemaVersion: "0.0.6",
      runId: this.runId,
      agent: this.agent,
      events,
      snapshots: [snapshot],
      artifacts: records.artifacts,
      validations: records.validations,
      evidence: records.evidence,
      feedback: records.feedback,
      intents: records.intents,
      constraints: records.constraints,
      successCriteria: records.successCriteria,
      plans: records.plans,
      trajectories: records.trajectories,
      stepQuality: records.stepQuality,
      trajectoryFindings: records.trajectoryFindings,
      contracts: records.contracts,
      contractCheckpoints: records.contractCheckpoints,
      contractGates: records.contractGates,
      contractViolations: records.contractViolations,
      reflections: records.reflections,
      corrections: records.corrections,
      expectations: this.expectations.map((item) => structuredClone(item)),
      actions: this.actions.map((item) => structuredClone(item)),
      result: {
        ...(error ? { status, summary: error, error } : { status, summary: status }),
        ...(finishReason ? { finishReason } : {})
      }
    };
  }
}

function deriveTraceRecords(events: AgentEvent[]): {
  artifacts: ArtifactRecord[];
  validations: ValidationRecord[];
  evidence: EvidenceBundle[];
  feedback: FeedbackRecord[];
  intents: IntentRecord[];
  constraints: ConstraintRecord[];
  successCriteria: SuccessCriteriaRecord[];
  plans: PlanRecord[];
  trajectories: TrajectoryRecord[];
  stepQuality: StepQualityRecord[];
  trajectoryFindings: TrajectoryFindingRecord[];
  contracts: ContractRecord[];
  contractCheckpoints: ContractCheckpointRecord[];
  contractGates: ContractGateRecord[];
  contractViolations: ContractViolationRecord[];
  reflections: ReflectionRecord[];
  corrections: CorrectionRecord[];
} {
  const artifacts = new Map<string, ArtifactRecord>();
  const validations = new Map<string, ValidationRecord>();
  const evidence = new Map<string, EvidenceBundle>();
  const feedback = new Map<string, FeedbackRecord>();
  const intents = new Map<string, IntentRecord>();
  const constraints = new Map<string, ConstraintRecord>();
  const successCriteria = new Map<string, SuccessCriteriaRecord>();
  const plans = new Map<string, PlanRecord>();
  const trajectories = new Map<string, TrajectoryRecord>();
  const stepQuality = new Map<string, StepQualityRecord>();
  const trajectoryFindings = new Map<string, TrajectoryFindingRecord>();
  const contracts = new Map<string, ContractRecord>();
  const contractCheckpoints = new Map<string, ContractCheckpointRecord>();
  const contractGates = new Map<string, ContractGateRecord>();
  const contractViolations = new Map<string, ContractViolationRecord>();
  const reflections = new Map<string, ReflectionRecord>();
  const corrections = new Map<string, CorrectionRecord>();

  for (const event of events) {
    switch (event.type) {
      case "artifact.created":
        artifacts.set(event.artifactId, {
          artifactId: event.artifactId,
          runId: event.runId,
          kind: event.kind,
          path: event.path,
          name: event.name,
          source: event.source,
          sha256: event.sha256,
          sizeBytes: event.sizeBytes,
          createdAt: event.timestamp
        });
        break;
      case "validation.started":
        validations.set(event.validationId, {
          validationId: event.validationId,
          runId: event.runId,
          kind: event.kind,
          targetId: event.targetId,
          targetType: event.targetType,
          status: "running",
          evidenceIds: [],
          startedAt: event.timestamp
        });
        break;
      case "validation.finished": {
        const existing = validations.get(event.validationId);
        if (existing) {
          existing.status = event.status;
          existing.summary = event.summary;
          existing.evidenceIds = [...event.evidenceIds];
          existing.finishedAt = event.timestamp;
        }
        break;
      }
      case "evidence.created":
        evidence.set(event.evidenceId, {
          evidenceId: event.evidenceId,
          runId: event.runId,
          kind: event.kind,
          title: event.title,
          summary: event.summary,
          artifactId: event.artifactId,
          path: event.path,
          data: event.data,
          targets: [],
          createdAt: event.timestamp
        });
        break;
      case "evidence.attached":
        if ("targetId" in event) {
          const bundle = evidence.get(event.evidenceId);
          if (bundle) bundle.targets.push({ targetId: event.targetId, targetType: event.targetType });
        }
        break;
      case "feedback.received":
        feedback.set(event.feedbackId, {
          feedbackId: event.feedbackId,
          runId: event.runId,
          source: event.source,
          targetId: event.targetId,
          summary: event.summary,
          severity: event.severity,
          status: "received",
          evidenceIds: [...event.evidenceIds],
          createdAt: event.timestamp,
          updatedAt: event.timestamp
        });
        break;
      case "feedback.triaged": {
        const record = feedback.get(event.feedbackId);
        if (record) {
          record.category = event.category;
          record.decision = event.decision;
          record.reason = event.reason;
          record.status = "triaged";
          record.updatedAt = event.timestamp;
        }
        break;
      }
      case "feedback.regression_added": {
        const record = feedback.get(event.feedbackId);
        if (record) {
          const validation = validations.get(event.validationId);
          record.regression = {
            testName: event.testName,
            file: event.file,
            validationId: event.validationId,
            evidenceIds: [...event.evidenceIds],
            status: validationStatusForRegression(validation?.status)
          };
          record.status = "regression_added";
          record.updatedAt = event.timestamp;
        }
        break;
      }
      case "feedback.closed": {
        const record = feedback.get(event.feedbackId);
        if (record) {
          record.resolution = event.resolution;
          record.fixCommitHash = event.fixCommitHash;
          record.status = "closed";
          record.updatedAt = event.timestamp;
        }
        break;
      }
      case "intent.captured":
        intents.set(event.intentId, {
          intentId: event.intentId,
          runId: event.runId,
          summary: event.summary,
          userGoal: event.userGoal,
          taskType: event.taskType,
          targetArtifactId: event.targetArtifactId,
          sourceMessageId: event.sourceMessageId,
          confidence: event.confidence,
          status: "captured",
          createdAt: event.timestamp,
          updatedAt: event.timestamp
        });
        break;
      case "intent.updated": {
        const record = intents.get(event.intentId);
        if (record) {
          record.summary = event.summary;
          record.status = "updated";
          record.updatedAt = event.timestamp;
        }
        break;
      }
      case "intent.mismatch_detected": {
        const record = intents.get(event.intentId);
        if (record) {
          record.status = "mismatch_detected";
          record.mismatch = {
            targetId: event.targetId,
            summary: event.summary,
            severity: event.severity,
            evidenceIds: [...event.evidenceIds]
          };
          record.updatedAt = event.timestamp;
        }
        break;
      }
      case "constraint.created":
        constraints.set(event.constraintId, {
          constraintId: event.constraintId,
          runId: event.runId,
          kind: event.kind,
          text: event.text,
          targetId: event.targetId,
          status: "open",
          evidenceIds: [],
          createdAt: event.timestamp,
          updatedAt: event.timestamp
        });
        break;
      case "constraint.status_changed": {
        const record = constraints.get(event.constraintId);
        if (record) {
          record.status = event.status;
          record.evidenceIds = [...event.evidenceIds];
          record.updatedAt = event.timestamp;
        }
        break;
      }
      case "success_criteria.created":
        successCriteria.set(event.criteriaId, {
          criteriaId: event.criteriaId,
          runId: event.runId,
          text: event.text,
          kind: event.kind,
          targetId: event.targetId,
          status: "open",
          evidenceIds: [],
          createdAt: event.timestamp,
          updatedAt: event.timestamp
        });
        break;
      case "success_criteria.status_changed": {
        const record = successCriteria.get(event.criteriaId);
        if (record) {
          record.status = event.status;
          record.evidenceIds = [...event.evidenceIds];
          record.updatedAt = event.timestamp;
        }
        break;
      }
      case "plan.proposed":
        plans.set(event.planId, {
          planId: event.planId,
          runId: event.runId,
          intentId: event.intentId,
          steps: [...event.steps],
          status: "proposed",
          createdAt: event.timestamp,
          updatedAt: event.timestamp
        });
        break;
      case "plan.revised": {
        const record = plans.get(event.planId);
        if (record) {
          record.steps = [...event.steps];
          record.status = "revised";
          record.reason = event.reason;
          record.updatedAt = event.timestamp;
        }
        break;
      }
      case "plan.completed": {
        const record = plans.get(event.planId);
        if (record) {
          record.status = "completed";
          record.updatedAt = event.timestamp;
        }
        break;
      }
      case "trajectory.started":
        trajectories.set(event.trajectoryId, {
          trajectoryId: event.trajectoryId,
          runId: event.runId,
          intentId: event.intentId,
          planId: event.planId,
          targetEventIds: [...event.targetEventIds],
          findingIds: [],
          status: "started",
          createdAt: event.timestamp,
          updatedAt: event.timestamp
        });
        break;
      case "trajectory.step_reviewed":
        stepQuality.set(event.stepQualityId, {
          stepQualityId: event.stepQualityId,
          runId: event.runId,
          targetEventId: event.targetEventId,
          category: event.category,
          status: event.status,
          summary: event.summary,
          evidenceIds: [...event.evidenceIds],
          createdAt: event.timestamp
        });
        break;
      case "trajectory.finding_created": {
        trajectoryFindings.set(event.findingId, {
          findingId: event.findingId,
          runId: event.runId,
          trajectoryId: event.trajectoryId,
          kind: event.kind,
          severity: event.severity,
          summary: event.summary,
          targetEventIds: [...event.targetEventIds],
          evidenceIds: [...event.evidenceIds],
          createdAt: event.timestamp
        });
        const trajectory = ensureTrajectoryRecord(trajectories, event.trajectoryId, event.runId, event.timestamp);
        if (!trajectory.findingIds.includes(event.findingId)) trajectory.findingIds.push(event.findingId);
        trajectory.updatedAt = event.timestamp;
        break;
      }
      case "trajectory.finished": {
        const trajectory = ensureTrajectoryRecord(trajectories, event.trajectoryId, event.runId, event.timestamp);
        trajectory.status = "finished";
        trajectory.rating = event.rating;
        trajectory.summary = event.summary;
        trajectory.updatedAt = event.timestamp;
        break;
      }
      case "contract.declared":
        contracts.set(event.contractId, {
          contractId: event.contractId,
          runId: event.runId,
          version: event.version,
          intent: structuredClone(event.intent),
          boundaries: structuredClone(event.boundaries),
          checkpointIds: event.checkpoints.map((checkpoint) => checkpoint.id),
          gateIds: event.gates.map((gate) => gate.id),
          violationIds: [],
          status: "declared",
          createdAt: event.timestamp,
          updatedAt: event.timestamp
        });
        for (const checkpoint of event.checkpoints) {
          contractCheckpoints.set(checkpoint.id, {
            checkpointId: checkpoint.id,
            runId: event.runId,
            contractId: event.contractId,
            order: checkpoint.order,
            phase: checkpoint.phase,
            requires: structuredClone(checkpoint.requires),
            status: "pending",
            evidenceIds: [],
            targetEventIds: [],
            createdAt: event.timestamp,
            updatedAt: event.timestamp
          });
        }
        for (const gate of event.gates) {
          contractGates.set(gate.id, {
            gateId: gate.id,
            runId: event.runId,
            contractId: event.contractId,
            before: gate.before,
            blockOn: [...gate.blockOn],
            status: "pending",
            violationIds: [],
            targetEventIds: [],
            createdAt: event.timestamp,
            updatedAt: event.timestamp
          });
        }
        break;
      case "contract.checkpoint.started": {
        const checkpoint = contractCheckpoints.get(event.checkpointId);
        if (checkpoint) {
          // status "na" (frozen criteria na-second-state §1): the wire's
          // not-applicable emission; absent = the historical started.
          checkpoint.status = event.status ?? "started";
          checkpoint.targetEventIds = [...event.targetEventIds];
          checkpoint.updatedAt = event.timestamp;
        }
        break;
      }
      case "contract.checkpoint.satisfied": {
        const checkpoint = contractCheckpoints.get(event.checkpointId);
        if (checkpoint) {
          checkpoint.status = "satisfied";
          checkpoint.evidenceIds = [...event.evidenceIds];
          checkpoint.targetEventIds = [...event.targetEventIds];
          checkpoint.updatedAt = event.timestamp;
        }
        refreshContractRecordStatus(contracts, contractCheckpoints, contractGates, contractViolations, event.contractId, event.timestamp);
        break;
      }
      case "contract.violation.raised": {
        contractViolations.set(event.violationId, {
          violationId: event.violationId,
          runId: event.runId,
          contractId: event.contractId,
          checkpointId: event.checkpointId,
          gateId: event.gateId,
          severity: event.severity,
          reason: event.reason,
          suggestedFix: event.suggestedFix,
          targetEventIds: [...event.targetEventIds],
          createdAt: event.timestamp
        });
        const contract = contracts.get(event.contractId);
        if (contract) {
          if (!contract.violationIds.includes(event.violationId)) contract.violationIds.push(event.violationId);
          if (event.severity === "major" || event.severity === "blocking") contract.status = "violated";
          contract.updatedAt = event.timestamp;
        }
        if (event.checkpointId) {
          const checkpoint = contractCheckpoints.get(event.checkpointId);
          if (checkpoint) {
            checkpoint.status = "violated";
            checkpoint.targetEventIds = [...event.targetEventIds];
            checkpoint.updatedAt = event.timestamp;
          }
        }
        if (event.gateId) {
          const gate = contractGates.get(event.gateId);
          if (gate) {
            if (!gate.violationIds.includes(event.violationId)) gate.violationIds.push(event.violationId);
            gate.status = event.severity === "blocking" ? "blocked" : "failed";
            gate.targetEventIds = [...event.targetEventIds];
            gate.updatedAt = event.timestamp;
          }
        }
        break;
      }
      case "contract.gate.evaluated": {
        const gate = contractGates.get(event.gateId);
        if (gate) {
          gate.status = event.status;
          gate.violationIds = [...event.violationIds];
          gate.targetEventIds = [...event.targetEventIds];
          gate.summary = event.summary;
          gate.updatedAt = event.timestamp;
        }
        refreshContractRecordStatus(contracts, contractCheckpoints, contractGates, contractViolations, event.contractId, event.timestamp);
        break;
      }
      case "reflection.created":
        reflections.set(event.reflectionId, {
          reflectionId: event.reflectionId,
          runId: event.runId,
          triggerType: event.triggerType,
          triggerId: event.triggerId,
          summary: event.summary,
          rootCause: event.rootCause,
          correctionPlan: event.correctionPlan,
          targetEventIds: [...event.targetEventIds],
          status: "open",
          evidenceIds: [],
          correctionIds: [],
          createdAt: event.timestamp,
          updatedAt: event.timestamp
        });
        break;
      case "reflection.resolved": {
        const reflection = reflections.get(event.reflectionId);
        if (reflection) {
          reflection.status = "resolved";
          reflection.resolution = event.resolution;
          reflection.evidenceIds = [...event.evidenceIds];
          reflection.updatedAt = event.timestamp;
        }
        break;
      }
      case "correction.applied": {
        corrections.set(event.correctionId, {
          correctionId: event.correctionId,
          runId: event.runId,
          reflectionId: event.reflectionId,
          targetType: event.targetType,
          targetId: event.targetId,
          summary: event.summary,
          evidenceIds: [...event.evidenceIds],
          createdAt: event.timestamp
        });
        const reflection = reflections.get(event.reflectionId);
        if (reflection) {
          if (!reflection.correctionIds.includes(event.correctionId)) reflection.correctionIds.push(event.correctionId);
          reflection.updatedAt = event.timestamp;
        }
        break;
      }
      default:
        break;
    }
  }

  return {
    artifacts: [...artifacts.values()],
    validations: [...validations.values()],
    evidence: [...evidence.values()],
    feedback: [...feedback.values()],
    intents: [...intents.values()],
    constraints: [...constraints.values()],
    successCriteria: [...successCriteria.values()],
    plans: [...plans.values()],
    trajectories: [...trajectories.values()],
    stepQuality: [...stepQuality.values()],
    trajectoryFindings: [...trajectoryFindings.values()],
    contracts: [...contracts.values()],
    contractCheckpoints: [...contractCheckpoints.values()],
    contractGates: [...contractGates.values()],
    contractViolations: [...contractViolations.values()],
    reflections: [...reflections.values()],
    corrections: [...corrections.values()]
  };
}

function refreshContractRecordStatus(
  contracts: Map<string, ContractRecord>,
  checkpoints: Map<string, ContractCheckpointRecord>,
  gates: Map<string, ContractGateRecord>,
  violations: Map<string, ContractViolationRecord>,
  contractId: string,
  timestamp: number
): void {
  const contract = contracts.get(contractId);
  if (!contract) return;

  const hasMajorViolation = [...violations.values()].some(
    (violation) => violation.contractId === contractId && (violation.severity === "major" || violation.severity === "blocking")
  );
  if (hasMajorViolation) {
    contract.status = "violated";
    contract.updatedAt = timestamp;
    return;
  }

  const ownCheckpoints = [...checkpoints.values()].filter((checkpoint) => checkpoint.contractId === contractId);
  const ownGates = [...gates.values()].filter((gate) => gate.contractId === contractId);
  const checkpointsSatisfied = ownCheckpoints.length > 0 && ownCheckpoints.every((checkpoint) => checkpoint.status === "satisfied");
  const gatesPassed = ownGates.length > 0 && ownGates.every((gate) => gate.status === "passed");
  contract.status = checkpointsSatisfied && gatesPassed ? "satisfied" : "declared";
  contract.updatedAt = timestamp;
}

function ensureTrajectoryRecord(records: Map<string, TrajectoryRecord>, trajectoryId: string, runId: string, timestamp: number): TrajectoryRecord {
  const existing = records.get(trajectoryId);
  if (existing) return existing;

  const created: TrajectoryRecord = {
    trajectoryId,
    runId,
    intentId: "unknown",
    targetEventIds: [],
    findingIds: [],
    status: "started",
    createdAt: timestamp,
    updatedAt: timestamp
  };
  records.set(trajectoryId, created);
  return created;
}

function validationStatusForRegression(status: ValidationRecord["status"] | undefined): RegressionBinding["status"] {
  if (status === "passed" || status === "failed" || status === "blocked") return status;
  return "unknown";
}

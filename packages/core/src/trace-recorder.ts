import type { AgentDOM } from "./agent-dom.js";
import type {
  AgentEvent,
  ArtifactKind,
  ArtifactSource,
  EvidenceKind,
  FeedbackCategory,
  FeedbackDecision,
  FeedbackSeverity,
  FeedbackSource,
  RunStatus,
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

export type AgentTrace = AgentTraceV001 | AgentTraceV002;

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

  createTrace(events: AgentEvent[], snapshot: AgentDOM): AgentTraceV002 {
    const finished = [...events].reverse().find((event) => event.type === "run.finished");
    const status = finished?.type === "run.finished" ? finished.status : "failed";
    const error = finished?.type === "run.finished" ? finished.error : "run_not_finished";
    const records = deriveTraceRecords(events);

    return {
      schemaVersion: "0.0.2",
      runId: this.runId,
      agent: this.agent,
      events,
      snapshots: [snapshot],
      artifacts: records.artifacts,
      validations: records.validations,
      evidence: records.evidence,
      feedback: records.feedback,
      expectations: this.expectations.map((item) => structuredClone(item)),
      actions: this.actions.map((item) => structuredClone(item)),
      result: error ? { status, summary: error, error } : { status, summary: status }
    };
  }
}

function deriveTraceRecords(events: AgentEvent[]): {
  artifacts: ArtifactRecord[];
  validations: ValidationRecord[];
  evidence: EvidenceBundle[];
  feedback: FeedbackRecord[];
} {
  const artifacts = new Map<string, ArtifactRecord>();
  const validations = new Map<string, ValidationRecord>();
  const evidence = new Map<string, EvidenceBundle>();
  const feedback = new Map<string, FeedbackRecord>();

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
      default:
        break;
    }
  }

  return {
    artifacts: [...artifacts.values()],
    validations: [...validations.values()],
    evidence: [...evidence.values()],
    feedback: [...feedback.values()]
  };
}

function validationStatusForRegression(status: ValidationRecord["status"] | undefined): RegressionBinding["status"] {
  if (status === "passed" || status === "failed" || status === "blocked") return status;
  return "unknown";
}

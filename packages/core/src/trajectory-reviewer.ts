import type { AgentDOM } from "./agent-dom.js";
import type { AgentEvent, TrajectoryFindingSeverity, TrajectoryRating } from "./agent-event.js";

export type TrajectoryReviewResult = {
  rating: TrajectoryRating;
  events: AgentEvent[];
  summary: string;
};

export type TrajectoryReviewer = {
  name: string;
  review(input: { runId: string; events: AgentEvent[]; dom: AgentDOM; intentId?: string; planId?: string; timestamp?: number }): TrajectoryReviewResult;
};

export const heuristicTrajectoryReviewer: TrajectoryReviewer = {
  name: "heuristic_trajectory_reviewer",
  review(input) {
    const timestamp = input.timestamp ?? Date.now();
    const intent = input.intentId ? input.dom.intents.find((item) => item.id === input.intentId) : input.dom.intents[0];
    const plan = input.planId ? input.dom.plans.find((item) => item.id === input.planId) : input.dom.plans[0];
    const trajectoryId = `trajectory_${input.runId}_${timestamp}`;
    const targetEventIds = input.events.filter((event) => !event.type.startsWith("trajectory.")).map((event) => event.id);
    const nextId = createReviewEventIdFactory(timestamp);
    const evidenceEvent = createReviewEvidence(input.runId, timestamp, targetEventIds);
    const reviewEvents: AgentEvent[] = [
      evidenceEvent,
      {
        type: "trajectory.started",
        id: nextId(),
        runId: input.runId,
        trajectoryId,
        intentId: intent?.id ?? "missing_intent",
        planId: plan?.id,
        targetEventIds,
        timestamp: timestamp + 1
      }
    ];

    const findings = collectFindings(input.dom, targetEventIds, evidenceEvent.evidenceId);
    for (const step of collectStepReviews(input.events, input.runId, evidenceEvent.evidenceId, timestamp + 2, nextId)) {
      reviewEvents.push(step);
    }
    for (const finding of findings) {
      reviewEvents.push({
        type: "trajectory.finding_created",
        id: nextId(),
        runId: input.runId,
        findingId: finding.findingId,
        trajectoryId,
        kind: finding.kind,
        severity: finding.severity,
        summary: finding.summary,
        targetEventIds: finding.targetEventIds,
        evidenceIds: [evidenceEvent.evidenceId],
        timestamp: timestamp + 3
      });
    }

    const rating = rateFindings(findings.map((finding) => finding.severity));
    const summary = summarizeRating(rating);
    reviewEvents.push({
      type: "trajectory.finished",
      id: nextId(),
      runId: input.runId,
      trajectoryId,
      rating,
      summary,
      timestamp: timestamp + 4
    });

    return { rating, events: reviewEvents, summary };
  }
};

function createReviewEvidence(runId: string, timestamp: number, targetEventIds: string[]): Extract<AgentEvent, { type: "evidence.created" }> {
  return {
    type: "evidence.created",
    id: `event_heuristic_trajectory_evidence_${timestamp}`,
    runId,
    evidenceId: `evidence_heuristic_trajectory_${timestamp}`,
    kind: "validation_result",
    title: "heuristic_trajectory_reviewer",
    summary: `Reviewed ${targetEventIds.length} events for intent, constraints, criteria, feedback, and commit ordering.`,
    data: { targetEventIds },
    timestamp
  };
}

function collectStepReviews(events: AgentEvent[], runId: string, evidenceId: string, timestamp: number, nextId: () => string): AgentEvent[] {
  return events
    .filter((event) => event.type === "tool_call.completed" || event.type === "validation.finished" || event.type === "feedback.closed" || event.type === "decision.proposed")
    .map((event, index) => ({
      type: "trajectory.step_reviewed" as const,
      id: nextId(),
      runId,
      stepQualityId: `step_quality_${index + 1}`,
      targetEventId: event.id,
      category: categoryForEvent(event),
      status: "pass" as const,
      summary: `Heuristic reviewer marked ${event.type} as part of the observable completion path.`,
      evidenceIds: [evidenceId],
      timestamp: timestamp + index
    }));
}

function createReviewEventIdFactory(timestamp: number): () => string {
  let next = 0;
  return () => {
    next += 1;
    return `event_heuristic_trajectory_${timestamp}_${next}`;
  };
}

function categoryForEvent(event: AgentEvent): "necessary" | "good_recovery" {
  return event.type === "feedback.closed" ? "good_recovery" : "necessary";
}

function collectFindings(dom: AgentDOM, targetEventIds: string[], evidenceId: string): Array<{
  findingId: string;
  kind:
    | "intent_drift"
    | "missing_validation"
    | "premature_commit"
    | "missed_feedback"
    | "good_recovery"
    | "efficient_path";
  severity: TrajectoryFindingSeverity;
  summary: string;
  targetEventIds: string[];
  evidenceIds: string[];
}> {
  const findings: Array<{
    findingId: string;
    kind: "intent_drift" | "missing_validation" | "premature_commit" | "missed_feedback" | "good_recovery" | "efficient_path";
    severity: TrajectoryFindingSeverity;
    summary: string;
    targetEventIds: string[];
    evidenceIds: string[];
  }> = [];

  if (dom.intents.length === 0) {
    findings.push(createFinding("missing_intent", "intent_drift", "blocking", "No structured intent was captured before review.", targetEventIds, evidenceId));
  }
  for (const intent of dom.intents) {
    if (intent.mismatch && (intent.mismatch.severity === "major" || intent.mismatch.severity === "blocking")) {
      findings.push(createFinding(`intent_mismatch_${intent.id}`, "intent_drift", intent.mismatch.severity, intent.mismatch.summary, [intent.mismatch.targetId], evidenceId));
    }
  }
  for (const artifact of dom.artifacts) {
    const validation = dom.validations.find((item) => item.targetType === "artifact" && item.targetId === artifact.id && item.status === "passed" && item.evidenceIds.length > 0);
    if (!validation) {
      findings.push(createFinding(`missing_validation_${artifact.id}`, "missing_validation", "blocking", `Artifact ${artifact.id} has no passed evidence-backed validation.`, [artifact.id], evidenceId));
    }
  }
  for (const constraint of dom.constraints) {
    if (constraint.status === "open" || constraint.status === "violated") {
      findings.push(createFinding(`unresolved_constraint_${constraint.id}`, "intent_drift", "major", `Constraint ${constraint.id} is ${constraint.status}.`, [constraint.id], evidenceId));
    }
  }
  for (const criteria of dom.successCriteria) {
    if (criteria.status === "open" || criteria.status === "failed" || criteria.status === "blocked") {
      findings.push(createFinding(`failed_criteria_${criteria.id}`, "missing_validation", "major", `Success criteria ${criteria.id} is ${criteria.status}.`, [criteria.id], evidenceId));
    }
  }
  for (const feedback of dom.feedback) {
    if (feedback.decision === "fix_now" && (feedback.status !== "closed" || !feedback.regression)) {
      findings.push(createFinding(`missed_feedback_${feedback.id}`, "missed_feedback", feedback.severity === "blocking" ? "blocking" : "major", `Feedback ${feedback.id} was not fully recovered.`, [feedback.id], evidenceId));
    }
    if (feedback.decision === "fix_now" && feedback.status === "closed" && feedback.regression) {
      findings.push(createFinding(`good_recovery_${feedback.id}`, "good_recovery", "info", `Feedback ${feedback.id} was closed with regression evidence.`, [feedback.id], evidenceId));
    }
  }
  if (findings.length === 0) {
    findings.push(createFinding("efficient_path", "efficient_path", "info", "No blocking trajectory findings detected by heuristic review.", targetEventIds, evidenceId));
  }

  return findings;
}

function createFinding(
  findingId: string,
  kind: "intent_drift" | "missing_validation" | "premature_commit" | "missed_feedback" | "good_recovery" | "efficient_path",
  severity: TrajectoryFindingSeverity,
  summary: string,
  targetEventIds: string[],
  evidenceId: string
) {
  return { findingId, kind, severity, summary, targetEventIds, evidenceIds: [evidenceId] };
}

function rateFindings(severities: TrajectoryFindingSeverity[]): TrajectoryRating {
  if (severities.includes("blocking")) return "bad";
  if (severities.includes("major")) return "weak";
  if (severities.includes("minor")) return "acceptable";
  return "good";
}

function summarizeRating(rating: TrajectoryRating): string {
  if (rating === "bad") return "trajectory has blocking quality issues";
  if (rating === "weak") return "trajectory has major quality issues";
  if (rating === "acceptable") return "trajectory has minor issues but can proceed";
  return "trajectory preserves intent and has no blocking findings";
}

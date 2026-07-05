import type {
  AgentDOM,
  ArtifactNode,
  ClaimNode,
  ConstraintNode,
  ContractGateNode,
  ContractNode,
  ContractViolationNode,
  CorrectionNode,
  DecisionNode,
  EvidenceNode,
  FeedbackNode,
  IntentNode,
  ObligationNode,
  ReflectionNode,
  SuccessCriteriaNode,
  ToolCallNode,
  TrajectoryFindingNode,
  TrajectoryNode,
  ValidationNode,
  ViolationNode
} from "./agent-dom.js";
import type { AgentTraceGraph } from "./agent-trace-graph.js";
import {
  missingTraceGraphEventIds,
  missingTraceGraphIds,
  projectAgentTraceGraph,
  traceGraphHasNode,
  traceGraphHasTrigger,
  traceGraphTargetId
} from "./agent-trace-graph.js";
import type { AgentTrace } from "./trace-recorder.js";

export type FineCheckName = "intent" | "evidence" | "trajectory" | "reflection" | "correction" | "commit";

export type GateBlocker = {
  code: string;
  message: string;
  expectationMessage?: string;
  traceRef?: string;
  evidenceIds: string[];
  reason?: string;
  fix?: string;
  hint?: string;
};

export type GateCheckResult = {
  name: FineCheckName;
  status: "passed" | "failed";
  blockers: string[];
  hints: string[];
};

export type CommitReadinessResult = {
  status: "passed" | "failed";
  blockers: GateBlocker[];
};

type GateSurface = {
  graph: AgentTraceGraph;
  hasIntentSurface: boolean;
  hasEvidenceSurface: boolean;
  hasTrajectorySurface: boolean;
  hasContractSurface: boolean;
  hasReflectionSurface: boolean;
  toolCalls: ToolCallNode[];
  claims: ClaimNode[];
  obligations: ObligationNode[];
  violations: ViolationNode[];
  decisions: DecisionNode[];
  artifacts: ArtifactNode[];
  validations: ValidationNode[];
  evidence: EvidenceNode[];
  feedback: FeedbackNode[];
  intents: IntentNode[];
  constraints: ConstraintNode[];
  successCriteria: SuccessCriteriaNode[];
  trajectories: TrajectoryNode[];
  trajectoryFindings: TrajectoryFindingNode[];
  contracts: ContractNode[];
  contractGates: ContractGateNode[];
  contractViolations: ContractViolationNode[];
  reflections: ReflectionNode[];
  corrections: CorrectionNode[];
};

type ReflectionNeed = {
  triggerType: "feedback" | "trajectory_finding" | "contract_violation" | "validation_failure" | "intent_mismatch";
  triggerId: string;
  reason: string;
  suggestedFix: string;
};

export function runFineCheck(input: AgentDOM | AgentTrace, name: FineCheckName): GateCheckResult {
  const surface = toGateSurface(input);
  switch (name) {
    case "intent":
      return checkIntent(surface);
    case "evidence":
      return checkEvidence(surface);
    case "trajectory":
      return checkTrajectory(surface);
    case "reflection":
      return checkReflection(surface);
    case "correction":
      return checkCorrection(surface);
    case "commit":
      return checkCommit(surface);
  }
}

export function formatFineCheck(result: GateCheckResult): string {
  const lines = [`AgentWright ${result.name} check: ${result.status === "passed" ? "PASS" : "FAIL"}`];
  if (result.blockers.length > 0) lines.push(...result.blockers.map((blocker) => `blocker: ${blocker}`));
  if (result.hints.length > 0) lines.push(...result.hints.map((hint) => `hint: ${hint}`));
  return lines.join("\n");
}

export function evaluateCommitReadiness(input: AgentDOM | AgentTrace, decisionId?: string): CommitReadinessResult {
  const surface = toGateSurface(input);
  return evaluateCommitSurface(surface, decisionId);
}

function evaluateCommitSurface(surface: GateSurface, decisionId?: string): CommitReadinessResult {
  const blockers: GateBlocker[] = [];
  const evidence = (ids: string[]) => (ids.length > 0 ? ids.join(",") : "none");

  if (decisionId) {
    const decision = surface.decisions.find((item) => item.id === decisionId);
    if (!decision) {
      blockers.push(blocker("decision", decisionId, `decision:${decisionId}; trace=decisions:${decisionId}; evidence=none; reason=decision not found`, "decisions"));
    } else if (decision.status !== "proposed") {
      blockers.push(blocker("decision", decision.id, `decision:${decision.id}; trace=decisions:${decision.id}; evidence=none; reason=decision is ${decision.status}`, "decisions"));
    } else if (decision.name !== "final_answer") {
      blockers.push(blocker("decision", decision.id, `decision:${decision.id}; trace=decisions:${decision.id}; evidence=none; reason=decision is not final_answer`, "decisions"));
    }
  }

  for (const toolCall of surface.toolCalls) {
    if (toolCall.status === "requested" || toolCall.status === "approved") {
      blockers.push(blocker("pendingToolCall", toolCall.id, `pendingToolCall:${toolCall.id}; trace=toolCalls:${toolCall.id}; evidence=none; reason=pending tool call is ${toolCall.status}`, "toolCalls"));
    }
  }
  for (const obligation of surface.obligations) {
    if (obligation.status !== "resolved") {
      blockers.push(blocker("unresolvedObligation", obligation.id, `unresolvedObligation:${obligation.id}; trace=obligations:${obligation.id}; evidence=none; reason=obligation is ${obligation.status}`, "obligations"));
    }
  }
  for (const violation of surface.violations) {
    if (violation.severity === "hard") {
      blockers.push(blocker("hardViolation", violation.id, `hardViolation:${violation.id}; trace=violations:${violation.id}; evidence=none; reason=hard violation remains`, "violations"));
    }
  }
  for (const claim of surface.claims) {
    if (claim.status === "unsupported") {
      blockers.push(blocker("unsupportedClaim", claim.id, `unsupportedClaim:${claim.id}; trace=claims:${claim.id}; evidence=${evidence(claim.evidenceIds)}; reason=unsupported claim remains`, "claims", claim.evidenceIds));
    }
  }

  for (const finding of surface.trajectoryFindings) {
    if ((finding.severity === "blocking" || finding.severity === "major") && !hasResolvedReflection(surface, "trajectory_finding", finding.id)) {
      const blockerType = finding.severity === "blocking" ? "blockingFinding" : "trajectoryFinding";
      blockers.push(
        blocker(
          blockerType,
          finding.id,
          `${blockerType}:${finding.id}; trace=trajectoryFindings:${finding.id}; evidence=${evidence(finding.evidenceIds)}; reason=${finding.summary}; fix=record resolved reflection and correction`,
          "trajectoryFindings",
          finding.evidenceIds,
          "record resolved reflection and correction",
          finding.severity === "blocking" ? `blocking trajectory finding remains: ${finding.id}` : `major trajectory finding lacks resolved reflection: ${finding.id}`
        )
      );
    }
  }
  for (const trajectory of surface.trajectories) {
    if (trajectory.rating === "bad") {
      blockers.push(blocker("badTrajectory", trajectory.id, `badTrajectory:${trajectory.id}; trace=trajectories:${trajectory.id}; evidence=none; reason=trajectory rating is bad`, "trajectories"));
    }
    if (trajectory.status !== "finished" || !trajectory.rating) {
      blockers.push(blocker("unfinishedTrajectory", trajectory.id, `unfinishedTrajectory:${trajectory.id}; trace=trajectories:${trajectory.id}; evidence=none; reason=trajectory is not finished`, "trajectories"));
    }
  }
  for (const constraint of surface.constraints) {
    if (constraint.status === "open" || constraint.status === "violated") {
      blockers.push(
        blocker(
          "violatedConstraint",
          constraint.id,
          `violatedConstraint:${constraint.id}; trace=constraints:${constraint.id}; evidence=${evidence(constraint.evidenceIds)}; reason=constraint is ${constraint.status}`,
          "constraints",
          constraint.evidenceIds
        )
      );
    }
  }
  for (const criteria of surface.successCriteria) {
    if (criteria.status === "open" || criteria.status === "failed" || criteria.status === "blocked") {
      blockers.push(
        blocker(
          "failedSuccessCriteria",
          criteria.id,
          `failedSuccessCriteria:${criteria.id}; trace=successCriteria:${criteria.id}; evidence=${evidence(criteria.evidenceIds)}; reason=success criteria is ${criteria.status}`,
          "successCriteria",
          criteria.evidenceIds
        )
      );
    }
  }
  for (const validation of surface.validations) {
    if (validation.status === "running") {
      blockers.push(blocker("runningValidation", validation.id, `runningValidation:${validation.id}; trace=validations:${validation.id}; evidence=none; reason=validation is running`, "validations"));
    } else if (validation.status !== "passed") {
      blockers.push(
        blocker(
          "failedValidation",
          validation.id,
          `failedValidation:${validation.id}; trace=validations:${validation.id}; evidence=${evidence(validation.evidenceIds)}; reason=validation is ${validation.status}`,
          "validations",
          validation.evidenceIds
        )
      );
    }
    if (validation.evidenceIds.length === 0) {
      blockers.push(blocker("validationEvidence", validation.id, `validationEvidence:${validation.id}; trace=validations:${validation.id}; evidence=none; reason=validation has no evidence`, "validations", [], undefined, `validation missing evidence: ${validation.id}`));
    }
  }
  for (const feedback of surface.feedback) {
    if (feedback.evidenceIds.length === 0) {
      blockers.push(blocker("feedbackEvidence", feedback.id, `feedbackEvidence:${feedback.id}; trace=feedback:${feedback.id}; evidence=none; reason=feedback has no evidence`, "feedback"));
    }
    if (feedback.decision === "fix_now" && feedback.status !== "closed") {
      blockers.push(blocker("fixNowFeedback", feedback.id, `fixNowFeedback:${feedback.id}; trace=feedback:${feedback.id}; evidence=${evidence(feedback.evidenceIds)}; reason=fix_now feedback is not closed`, "feedback", feedback.evidenceIds, undefined, `fix_now feedback is not closed: ${feedback.id}`));
      continue;
    }
    if (feedback.severity === "major" && feedback.status !== "closed" && feedback.decision !== "defer") {
      blockers.push(
        blocker(
          "majorFeedback",
          feedback.id,
          `majorFeedback:${feedback.id}; trace=feedback:${feedback.id}; evidence=${evidence(feedback.evidenceIds)}; reason=major feedback is not fixed or deferred`,
          "feedback",
          feedback.evidenceIds
        )
      );
    }
    if (feedback.severity === "blocking" && feedback.status !== "closed") {
      blockers.push(
        blocker(
          "blockingFeedback",
          feedback.id,
          `blockingFeedback:${feedback.id}; trace=feedback:${feedback.id}; evidence=${evidence(feedback.evidenceIds)}; reason=blocking feedback is not closed`,
          "feedback",
          feedback.evidenceIds
        )
      );
    }
    if (feedback.decision === "fix_now" && !feedback.regression) {
      blockers.push(blocker("feedbackRegression", feedback.id, `feedbackRegression:${feedback.id}; trace=feedback:${feedback.id}; evidence=${evidence(feedback.evidenceIds)}; reason=fixed feedback missing regression`, "feedback", feedback.evidenceIds));
    }
  }
  for (const artifact of surface.artifacts) {
    if (surface.validations.length === 0) {
      blockers.push(blocker("artifactsWithoutValidations", artifact.id, `artifactsWithoutValidations:${artifact.id}; trace=artifacts:${artifact.id}; evidence=none; reason=artifacts exist without validations`, "artifacts", [], undefined, "artifacts exist without validations"));
      break;
    }
  }
  for (const artifact of surface.artifacts) {
    if (!surface.validations.some((validation) => validation.targetType === "artifact" && validation.targetId === artifact.id)) {
      blockers.push(blocker("artifactValidation", artifact.id, `artifactValidation:${artifact.id}; trace=artifacts:${artifact.id}; evidence=none; reason=artifact missing validation`, "artifacts", [], undefined, `artifact missing validation: ${artifact.id}`));
    }
  }
  for (const reflection of surface.reflections) {
    if (reflection.status !== "resolved") {
      blockers.push(blocker("reflection", reflection.id, `reflection:${reflection.id}; trace=reflections:${reflection.id}; evidence=${evidence(reflection.evidenceIds)}; reason=reflection is ${reflection.status}`, "reflections", reflection.evidenceIds));
    }
    if (reflection.correctionIds.length === 0) {
      blockers.push(blocker("reflectionCorrection", reflection.id, `reflectionCorrection:${reflection.id}; trace=reflections:${reflection.id}; evidence=none; reason=reflection has no correction`, "reflections"));
    }
  }
  for (const correction of surface.corrections) {
    if (correction.evidenceIds.length === 0) {
      blockers.push(blocker("correctionEvidence", correction.id, `correctionEvidence:${correction.id}; trace=corrections:${correction.id}; evidence=none; reason=correction has no evidence`, "corrections"));
    }
  }
  for (const contract of surface.contracts) {
    if (contract.status === "violated") {
      blockers.push(blocker("violatedContract", contract.id, `violatedContract:${contract.id}; trace=contracts:${contract.id}; evidence=none; reason=contract is violated`, "contracts", [], undefined, `contract is violated: ${contract.id}`));
    }
  }
  for (const violation of surface.contractViolations) {
    if (violation.severity === "major" || violation.severity === "blocking") {
      const gate = violation.gateId ? `; gate=${violation.gateId}` : "";
      const checkpoint = violation.checkpointId ? `; checkpoint=${violation.checkpointId}` : "";
      blockers.push(
        blocker(
          "contractViolation",
          violation.id,
          `contractViolation:${violation.id}; contract=${violation.contractId}${gate}${checkpoint}; trace=contractViolations:${violation.id}; targetEvents=${evidence(violation.targetEventIds)}; reason=${violation.reason}; fix=${violation.suggestedFix}`,
          "contractViolations",
          [],
          violation.suggestedFix
        )
      );
    }
  }
  for (const gate of surface.contractGates) {
    if (gate.status === "failed" || gate.status === "blocked") {
      blockers.push(
        blocker(
          "contractGate",
          gate.id,
          `contractGate:${gate.id}; contract=${gate.contractId}; trace=contractGates:${gate.id}; violations=${evidence(gate.violationIds)}; targetEvents=${evidence(gate.targetEventIds)}; reason=${gate.summary ?? `gate is ${gate.status}`}`,
          "contractGates"
        )
      );
    }
    if (gate.before === "commit" && gate.status !== "passed") {
      blockers.push(
        blocker(
          "contractCommitGate",
          gate.id,
          `contractCommitGate:${gate.id}; contract=${gate.contractId}; trace=contractGates:${gate.id}; violations=${evidence(gate.violationIds)}; targetEvents=${evidence(gate.targetEventIds)}; reason=commit gate is ${gate.status}`,
          "contractGates"
        )
      );
    }
  }
  if (surface.hasIntentSurface && surface.trajectories.length === 0) {
    blockers.push(blocker("missingTrajectory", "trajectory_quality", "missingTrajectory:trajectory_quality; trace=trajectories; evidence=none; reason=v0.0.3 quality gate has no trajectory", "trajectories"));
  }
  blockers.push(...commitProvenanceBlockers(surface));

  return { status: blockers.length > 0 ? "failed" : "passed", blockers };
}

function commitProvenanceBlockers(surface: GateSurface): GateBlocker[] {
  const blockers: GateBlocker[] = [];
  const evidence = (ids: string[]) => (ids.length > 0 ? ids.join(",") : "none");

  for (const intent of surface.intents) {
    if (!traceGraphHasNode(surface.graph, intent.sourceMessageId)) {
      blockers.push(
        blocker(
          "intentSource",
          intent.id,
          `intentSource:${intent.id}; trace=intents:${intent.id}; source=${intent.sourceMessageId}; evidence=none; reason=intent source message is missing`,
          "intents",
          [],
          "record the user message before capturing intent"
        )
      );
    }
    if (intent.mismatch) {
      const missing = missingTraceGraphIds(surface.graph, intent.mismatch.evidenceIds);
      if (missing.length > 0) {
        blockers.push(
          blocker(
            "intentMismatchEvidence",
            intent.id,
            `intentMismatchEvidence:${intent.id}; trace=intents:${intent.id}; evidence=${evidence(intent.mismatch.evidenceIds)}; missing=${missing.join(",")}; reason=intent mismatch references missing evidence`,
            "intents",
            intent.mismatch.evidenceIds
          )
        );
      }
    }
  }

  for (const validation of surface.validations) {
    const missing = missingTraceGraphIds(surface.graph, validation.evidenceIds);
    if (missing.length > 0) {
      blockers.push(
        blocker(
          "validationEvidenceMissing",
          validation.id,
          `validationEvidenceMissing:${validation.id}; trace=validations:${validation.id}; evidence=${evidence(validation.evidenceIds)}; missing=${missing.join(",")}; reason=validation evidence does not resolve`,
          "validations",
          validation.evidenceIds
        )
      );
    }
  }

  for (const feedback of surface.feedback) {
    const missing = missingTraceGraphIds(surface.graph, feedback.evidenceIds);
    if (missing.length > 0) {
      blockers.push(
        blocker(
          "feedbackEvidenceMissing",
          feedback.id,
          `feedbackEvidenceMissing:${feedback.id}; trace=feedback:${feedback.id}; evidence=${evidence(feedback.evidenceIds)}; missing=${missing.join(",")}; reason=feedback evidence does not resolve`,
          "feedback",
          feedback.evidenceIds
        )
      );
    }
    if (feedback.regression) {
      const missingRegression = missingTraceGraphIds(surface.graph, feedback.regression.evidenceIds);
      if (missingRegression.length > 0 || !traceGraphHasNode(surface.graph, feedback.regression.validationId)) {
        blockers.push(
          blocker(
            "feedbackRegressionProvenance",
            feedback.id,
            `feedbackRegressionProvenance:${feedback.id}; trace=feedback:${feedback.id}; validation=${feedback.regression.validationId}; evidence=${evidence(feedback.regression.evidenceIds)}; missing=${missingRegression.join(",") || "none"}; reason=feedback regression provenance does not resolve`,
            "feedback",
            feedback.regression.evidenceIds
          )
        );
      }
    }
  }

  for (const constraint of surface.constraints) {
    const missing = missingTraceGraphIds(surface.graph, constraint.evidenceIds);
    if (missing.length > 0) {
      blockers.push(
        blocker(
          "constraintEvidenceMissing",
          constraint.id,
          `constraintEvidenceMissing:${constraint.id}; trace=constraints:${constraint.id}; evidence=${evidence(constraint.evidenceIds)}; missing=${missing.join(",")}; reason=constraint evidence does not resolve`,
          "constraints",
          constraint.evidenceIds
        )
      );
    }
  }

  for (const criteria of surface.successCriteria) {
    const missing = missingTraceGraphIds(surface.graph, criteria.evidenceIds);
    if (missing.length > 0) {
      blockers.push(
        blocker(
          "successCriteriaEvidenceMissing",
          criteria.id,
          `successCriteriaEvidenceMissing:${criteria.id}; trace=successCriteria:${criteria.id}; evidence=${evidence(criteria.evidenceIds)}; missing=${missing.join(",")}; reason=success criteria evidence does not resolve`,
          "successCriteria",
          criteria.evidenceIds
        )
      );
    }
  }

  for (const trajectory of surface.trajectories) {
    const missingEvents = missingTraceGraphEventIds(surface.graph, trajectory.targetEventIds);
    if (!traceGraphHasNode(surface.graph, trajectory.intentId) || missingEvents.length > 0) {
      blockers.push(
        blocker(
          "trajectoryProvenance",
          trajectory.id,
          `trajectoryProvenance:${trajectory.id}; trace=trajectories:${trajectory.id}; intent=${trajectory.intentId}; missingEvents=${missingEvents.join(",") || "none"}; evidence=none; reason=trajectory target provenance does not resolve`,
          "trajectories"
        )
      );
    }
  }

  for (const finding of surface.trajectoryFindings) {
    const missingEvidence = missingTraceGraphIds(surface.graph, finding.evidenceIds);
    const missingEvents = missingTraceGraphEventIds(surface.graph, finding.targetEventIds);
    if (!traceGraphHasNode(surface.graph, finding.trajectoryId) || missingEvidence.length > 0 || missingEvents.length > 0) {
      blockers.push(
        blocker(
          "trajectoryFindingProvenance",
          finding.id,
          `trajectoryFindingProvenance:${finding.id}; trace=trajectoryFindings:${finding.id}; trajectory=${finding.trajectoryId}; evidence=${evidence(finding.evidenceIds)}; missingEvidence=${missingEvidence.join(",") || "none"}; missingEvents=${missingEvents.join(",") || "none"}; reason=trajectory finding provenance does not resolve`,
          "trajectoryFindings",
          finding.evidenceIds
        )
      );
    }
  }

  for (const reflection of surface.reflections) {
    const missingEvidence = missingTraceGraphIds(surface.graph, reflection.evidenceIds);
    const missingEvents = missingTraceGraphEventIds(surface.graph, reflection.targetEventIds);
    const missingCorrections = reflection.correctionIds.filter((id) => !traceGraphHasNode(surface.graph, id));
    if (!traceGraphHasTrigger(surface.graph, reflection.triggerType, reflection.triggerId) || missingEvidence.length > 0 || missingEvents.length > 0 || missingCorrections.length > 0) {
      blockers.push(
        blocker(
          "reflectionProvenance",
          reflection.id,
          `reflectionProvenance:${reflection.id}; trace=reflections:${reflection.id}; trigger=${reflection.triggerType}:${reflection.triggerId}; evidence=${evidence(reflection.evidenceIds)}; missingEvidence=${missingEvidence.join(",") || "none"}; missingEvents=${missingEvents.join(",") || "none"}; missingCorrections=${missingCorrections.join(",") || "none"}; reason=reflection provenance does not resolve`,
          "reflections",
          reflection.evidenceIds
        )
      );
    }
  }

  for (const correction of surface.corrections) {
    const missingEvidence = missingTraceGraphIds(surface.graph, correction.evidenceIds);
    if (!traceGraphHasNode(surface.graph, correction.reflectionId) || !traceGraphHasNode(surface.graph, traceGraphTargetId(correction.targetType, correction.targetId)) || missingEvidence.length > 0) {
      blockers.push(
        blocker(
          "correctionProvenance",
          correction.id,
          `correctionProvenance:${correction.id}; trace=corrections:${correction.id}; reflection=${correction.reflectionId}; target=${correction.targetType}:${correction.targetId}; evidence=${evidence(correction.evidenceIds)}; missingEvidence=${missingEvidence.join(",") || "none"}; reason=correction provenance does not resolve`,
          "corrections",
          correction.evidenceIds
        )
      );
    }
  }

  return blockers;
}

export function formatCommitBlocker(item: GateBlocker): string {
  return item.message;
}

export function formatCommitExpectation(item: GateBlocker): string {
  return item.expectationMessage ?? item.message;
}

function checkIntent(surface: GateSurface): GateCheckResult {
  const blockers: string[] = [];
  const hints: string[] = [];
  if (!surface.hasIntentSurface) return fail("intent", ["trace has no v0.0.3+ intent surface"], ["capture intent before testing agent behavior"]);

  if (surface.intents.length === 0) blockers.push("no intent was captured");
  for (const intent of surface.intents) {
    if (!traceGraphHasNode(surface.graph, intent.sourceMessageId)) {
      blockers.push(`intent ${intent.id} source message ${intent.sourceMessageId} is missing`);
      hints.push(`record message.sent before intent ${intent.id}`);
    }
    if (intent.mismatch && (intent.mismatch.severity === "major" || intent.mismatch.severity === "blocking")) {
      blockers.push(`intent ${intent.id} mismatch is ${intent.mismatch.severity}: ${intent.mismatch.summary}`);
      hints.push(`update behavior to satisfy intent ${intent.id}`);
    }
    if (intent.mismatch) {
      const missing = missingTraceGraphIds(surface.graph, intent.mismatch.evidenceIds);
      if (missing.length > 0) blockers.push(`intent ${intent.id} mismatch references missing evidence: ${missing.join(",")}`);
    }
  }
  for (const constraint of surface.constraints) {
    if (constraint.status === "open" || constraint.status === "violated") blockers.push(`constraint ${constraint.id} is ${constraint.status}`);
    const missing = missingTraceGraphIds(surface.graph, constraint.evidenceIds);
    if (missing.length > 0) blockers.push(`constraint ${constraint.id} references missing evidence: ${missing.join(",")}`);
  }
  for (const criteria of surface.successCriteria) {
    if (criteria.status === "open" || criteria.status === "failed" || criteria.status === "blocked") blockers.push(`success criteria ${criteria.id} is ${criteria.status}`);
    const missing = missingTraceGraphIds(surface.graph, criteria.evidenceIds);
    if (missing.length > 0) blockers.push(`success criteria ${criteria.id} references missing evidence: ${missing.join(",")}`);
  }
  return result("intent", blockers, hints);
}

function checkEvidence(surface: GateSurface): GateCheckResult {
  const blockers: string[] = [];
  const hints: string[] = [];

  if (surface.hasEvidenceSurface) {
    for (const validation of surface.validations) {
      if (validation.status !== "passed") blockers.push(`validation ${validation.id} is ${validation.status}`);
      if (validation.evidenceIds.length === 0) blockers.push(`validation ${validation.id} has no evidence`);
      const missing = missingTraceGraphIds(surface.graph, validation.evidenceIds);
      if (missing.length > 0) blockers.push(`validation ${validation.id} references missing evidence: ${missing.join(",")}`);
    }
    for (const feedback of surface.feedback) {
      if (feedback.evidenceIds.length === 0) blockers.push(`feedback ${feedback.id} has no evidence`);
      const missingFeedbackEvidence = missingTraceGraphIds(surface.graph, feedback.evidenceIds);
      if (missingFeedbackEvidence.length > 0) blockers.push(`feedback ${feedback.id} references missing evidence: ${missingFeedbackEvidence.join(",")}`);
      if (feedback.regression && feedback.regression.evidenceIds.length === 0) blockers.push(`feedback ${feedback.id} regression has no evidence`);
      if (feedback.regression) {
        const missingRegressionEvidence = missingTraceGraphIds(surface.graph, feedback.regression.evidenceIds);
        if (missingRegressionEvidence.length > 0) blockers.push(`feedback ${feedback.id} regression references missing evidence: ${missingRegressionEvidence.join(",")}`);
        if (!traceGraphHasNode(surface.graph, feedback.regression.validationId)) blockers.push(`feedback ${feedback.id} regression validation ${feedback.regression.validationId} is missing`);
      }
    }
  }
  if (surface.claims.some((claim) => claim.status === "unsupported")) blockers.push("snapshot contains unsupported claims");
  if (blockers.length > 0) hints.push("attach trace-backed evidence and rerun validation before commit");
  return result("evidence", blockers, hints);
}

function checkTrajectory(surface: GateSurface): GateCheckResult {
  if (!surface.hasTrajectorySurface) return fail("trajectory", ["trace has no v0.0.3+ trajectory surface"], ["record trajectory review before commit"]);

  const blockers: string[] = [];
  const hints: string[] = [];
  if (surface.trajectories.length === 0) blockers.push("no trajectory was reviewed");
  for (const trajectory of surface.trajectories) {
    if (trajectory.status !== "finished") blockers.push(`trajectory ${trajectory.id} is ${trajectory.status}`);
    if (!trajectory.rating) blockers.push(`trajectory ${trajectory.id} has no rating`);
    if (trajectory.rating === "bad") blockers.push(`trajectory ${trajectory.id} rating is bad`);
    if (!traceGraphHasNode(surface.graph, trajectory.intentId)) blockers.push(`trajectory ${trajectory.id} intent ${trajectory.intentId} is missing`);
    const missingTargets = missingTraceGraphEventIds(surface.graph, trajectory.targetEventIds);
    if (missingTargets.length > 0) blockers.push(`trajectory ${trajectory.id} references missing events: ${missingTargets.join(",")}`);
  }
  for (const finding of surface.trajectoryFindings) {
    if (finding.severity === "major" || finding.severity === "blocking") blockers.push(`trajectory finding ${finding.id} is ${finding.severity}: ${finding.kind}`);
    if (!traceGraphHasNode(surface.graph, finding.trajectoryId)) blockers.push(`trajectory finding ${finding.id} trajectory ${finding.trajectoryId} is missing`);
    const missingEvidence = missingTraceGraphIds(surface.graph, finding.evidenceIds);
    if (missingEvidence.length > 0) blockers.push(`trajectory finding ${finding.id} references missing evidence: ${missingEvidence.join(",")}`);
    const missingTargets = missingTraceGraphEventIds(surface.graph, finding.targetEventIds);
    if (missingTargets.length > 0) blockers.push(`trajectory finding ${finding.id} references missing events: ${missingTargets.join(",")}`);
  }
  if (blockers.length > 0) hints.push("review the failed trajectory, record reflection, and apply a correction");
  return result("trajectory", blockers, hints);
}

function checkReflection(surface: GateSurface): GateCheckResult {
  if (!surface.hasReflectionSurface) return fail("reflection", ["trace has no v0.0.5 reflection surface"], ["upgrade trace recording and emit reflection.created"]);

  const blockers: string[] = [];
  const hints: string[] = [];
  const needs = reflectionNeeds(surface);
  if (needs.length > 0 && surface.reflections.length === 0) blockers.push("behavior blockers exist but no reflection was recorded");

  for (const need of needs) {
    const reflection = surface.reflections.find((item) => item.triggerType === need.triggerType && item.triggerId === need.triggerId);
    if (!reflection) {
      blockers.push(`missing reflection for ${need.triggerType}:${need.triggerId}`);
      hints.push(need.suggestedFix);
      continue;
    }
    if (!traceGraphHasTrigger(surface.graph, reflection.triggerType, reflection.triggerId)) {
      blockers.push(`reflection ${reflection.id} trigger ${reflection.triggerType}:${reflection.triggerId} is missing`);
    }
    const missingTargets = missingTraceGraphEventIds(surface.graph, reflection.targetEventIds);
    if (missingTargets.length > 0) blockers.push(`reflection ${reflection.id} references missing events: ${missingTargets.join(",")}`);
    if (!reflection.rootCause.trim()) blockers.push(`reflection ${reflection.id} has no root cause`);
    if (!reflection.correctionPlan.trim()) blockers.push(`reflection ${reflection.id} has no correction plan`);
  }
  for (const reflection of surface.reflections) {
    if (!traceGraphHasTrigger(surface.graph, reflection.triggerType, reflection.triggerId)) {
      blockers.push(`reflection ${reflection.id} trigger ${reflection.triggerType}:${reflection.triggerId} is missing`);
    }
    const missingTargets = missingTraceGraphEventIds(surface.graph, reflection.targetEventIds);
    if (missingTargets.length > 0) blockers.push(`reflection ${reflection.id} references missing events: ${missingTargets.join(",")}`);
  }

  return result("reflection", blockers, hints);
}

function checkCorrection(surface: GateSurface): GateCheckResult {
  if (!surface.hasReflectionSurface) return fail("correction", ["trace has no v0.0.5 correction surface"], ["upgrade trace recording and emit correction.applied"]);

  const blockers: string[] = [];
  const hints: string[] = [];
  for (const reflection of surface.reflections) {
    if (reflection.correctionIds.length === 0) blockers.push(`reflection ${reflection.id} has no correction`);
    if (reflection.status !== "resolved") blockers.push(`reflection ${reflection.id} is ${reflection.status}`);
    if (reflection.status === "resolved" && reflection.evidenceIds.length === 0) blockers.push(`reflection ${reflection.id} resolved without evidence`);
    if (!traceGraphHasTrigger(surface.graph, reflection.triggerType, reflection.triggerId)) blockers.push(`reflection ${reflection.id} trigger ${reflection.triggerType}:${reflection.triggerId} is missing`);
    const missingReflectionEvidence = missingTraceGraphIds(surface.graph, reflection.evidenceIds);
    if (missingReflectionEvidence.length > 0) blockers.push(`reflection ${reflection.id} references missing evidence: ${missingReflectionEvidence.join(",")}`);
    for (const correctionId of reflection.correctionIds) {
      if (!traceGraphHasNode(surface.graph, correctionId)) blockers.push(`reflection ${reflection.id} correction ${correctionId} is missing`);
    }
  }
  for (const correction of surface.corrections) {
    if (correction.evidenceIds.length === 0) blockers.push(`correction ${correction.id} has no evidence`);
    if (!traceGraphHasNode(surface.graph, correction.reflectionId)) blockers.push(`correction ${correction.id} reflection ${correction.reflectionId} is missing`);
    if (!traceGraphHasNode(surface.graph, traceGraphTargetId(correction.targetType, correction.targetId))) blockers.push(`correction ${correction.id} target ${correction.targetType}:${correction.targetId} is missing`);
    const missingCorrectionEvidence = missingTraceGraphIds(surface.graph, correction.evidenceIds);
    if (missingCorrectionEvidence.length > 0) blockers.push(`correction ${correction.id} references missing evidence: ${missingCorrectionEvidence.join(",")}`);
  }
  if (blockers.length > 0) hints.push("apply a correction, attach evidence, and resolve the reflection");
  return result("correction", blockers, hints);
}

function checkCommit(surface: GateSurface): GateCheckResult {
  const blockers = evaluateCommitSurface(surface).blockers.map((item) => item.message);
  return result("commit", blockers, blockers.length > 0 ? ["do not commit until all fine-grained checks pass"] : []);
}

function toGateSurface(input: AgentDOM | AgentTrace): GateSurface {
  const graph = projectAgentTraceGraph(input);
  if (!isTrace(input)) {
    return {
      graph,
      hasIntentSurface: input.intents.length > 0 || input.constraints.length > 0 || input.successCriteria.length > 0 || input.plans.length > 0,
      hasEvidenceSurface: input.artifacts.length > 0 || input.validations.length > 0 || input.feedback.length > 0,
      hasTrajectorySurface: input.trajectories.length > 0 || input.trajectoryFindings.length > 0,
      hasContractSurface: input.contracts.length > 0 || input.contractGates.length > 0 || input.contractViolations.length > 0,
      hasReflectionSurface: true,
      toolCalls: input.toolCalls,
      claims: input.claims,
      obligations: input.obligations,
      violations: input.violations,
      decisions: input.decisions,
      artifacts: input.artifacts,
      validations: input.validations,
      evidence: input.evidence,
      feedback: input.feedback,
      intents: input.intents,
      constraints: input.constraints,
      successCriteria: input.successCriteria,
      trajectories: input.trajectories,
      trajectoryFindings: input.trajectoryFindings,
      contracts: input.contracts,
      contractGates: input.contractGates,
      contractViolations: input.contractViolations,
      reflections: input.reflections,
      corrections: input.corrections
    };
  }

  const snapshot = input.snapshots.at(-1);
  const validations = "validations" in input ? input.validations.map((item) => ({
    role: "validation" as const,
    id: item.validationId,
    kind: item.kind,
    targetId: item.targetId,
    targetType: item.targetType,
    status: item.status,
    summary: item.summary,
    evidenceIds: item.evidenceIds
  })) : snapshot?.validations ?? [];
  const feedback = "feedback" in input ? input.feedback.map((item) => ({
    role: "feedback" as const,
    id: item.feedbackId,
    source: item.source,
    targetId: item.targetId,
    summary: item.summary,
    severity: item.severity,
    category: item.category,
    decision: item.decision,
    reason: item.reason,
    regression: item.regression,
    resolution: item.resolution,
    fixCommitHash: item.fixCommitHash,
    status: item.status,
    evidenceIds: item.evidenceIds
  })) : snapshot?.feedback ?? [];

  return {
    graph,
    hasIntentSurface: "intents" in input,
    hasEvidenceSurface: "validations" in input,
    hasTrajectorySurface: "trajectories" in input,
    hasContractSurface: "contracts" in input,
    hasReflectionSurface: "reflections" in input,
    toolCalls: snapshot?.toolCalls ?? [],
    claims: snapshot?.claims ?? [],
    obligations: snapshot?.obligations ?? [],
    violations: snapshot?.violations ?? [],
    decisions: snapshot?.decisions ?? [],
    artifacts: "artifacts" in input ? input.artifacts.map((item) => ({
      role: "artifact" as const,
      id: item.artifactId,
      kind: item.kind,
      path: item.path,
      name: item.name,
      source: item.source,
      sha256: item.sha256,
      sizeBytes: item.sizeBytes
    })) : snapshot?.artifacts ?? [],
    validations,
    evidence: snapshot?.evidence ?? [],
    feedback,
    intents: "intents" in input ? input.intents.map((item) => ({
      role: "intent" as const,
      id: item.intentId,
      summary: item.summary,
      userGoal: item.userGoal,
      taskType: item.taskType,
      targetArtifactId: item.targetArtifactId,
      sourceMessageId: item.sourceMessageId,
      confidence: item.confidence,
      status: item.status,
      mismatch: item.mismatch
    })) : snapshot?.intents ?? [],
    constraints: "constraints" in input ? input.constraints.map((item) => ({
      role: "constraint" as const,
      id: item.constraintId,
      kind: item.kind,
      text: item.text,
      targetId: item.targetId,
      status: item.status,
      evidenceIds: item.evidenceIds
    })) : snapshot?.constraints ?? [],
    successCriteria: "successCriteria" in input ? input.successCriteria.map((item) => ({
      role: "success_criteria" as const,
      id: item.criteriaId,
      text: item.text,
      kind: item.kind,
      targetId: item.targetId,
      status: item.status,
      evidenceIds: item.evidenceIds
    })) : snapshot?.successCriteria ?? [],
    trajectories: "trajectories" in input ? input.trajectories.map((item) => ({
      role: "trajectory" as const,
      id: item.trajectoryId,
      intentId: item.intentId,
      planId: item.planId,
      targetEventIds: item.targetEventIds,
      findingIds: item.findingIds,
      rating: item.rating,
      summary: item.summary,
      status: item.status
    })) : snapshot?.trajectories ?? [],
    trajectoryFindings: "trajectoryFindings" in input ? input.trajectoryFindings.map((item) => ({
      role: "trajectory_finding" as const,
      id: item.findingId,
      trajectoryId: item.trajectoryId,
      kind: item.kind,
      severity: item.severity,
      summary: item.summary,
      targetEventIds: item.targetEventIds,
      evidenceIds: item.evidenceIds
    })) : snapshot?.trajectoryFindings ?? [],
    contracts: "contracts" in input ? input.contracts.map((item) => ({
      role: "contract" as const,
      id: item.contractId,
      version: item.version,
      intent: item.intent,
      boundaries: item.boundaries,
      checkpointIds: item.checkpointIds,
      gateIds: item.gateIds,
      violationIds: item.violationIds,
      status: item.status
    })) : snapshot?.contracts ?? [],
    contractGates: "contractGates" in input ? input.contractGates.map((item) => ({
      role: "contract_gate" as const,
      id: item.gateId,
      contractId: item.contractId,
      before: item.before,
      blockOn: item.blockOn,
      status: item.status,
      violationIds: item.violationIds,
      targetEventIds: item.targetEventIds,
      summary: item.summary
    })) : snapshot?.contractGates ?? [],
    contractViolations: "contractViolations" in input ? input.contractViolations.map((item) => ({
      role: "contract_violation" as const,
      id: item.violationId,
      contractId: item.contractId,
      checkpointId: item.checkpointId,
      gateId: item.gateId,
      severity: item.severity,
      reason: item.reason,
      suggestedFix: item.suggestedFix,
      targetEventIds: item.targetEventIds
    })) : snapshot?.contractViolations ?? [],
    reflections: "reflections" in input ? input.reflections.map((item) => ({
      role: "reflection" as const,
      id: item.reflectionId,
      triggerType: item.triggerType,
      triggerId: item.triggerId,
      summary: item.summary,
      rootCause: item.rootCause,
      correctionPlan: item.correctionPlan,
      targetEventIds: item.targetEventIds,
      status: item.status,
      resolution: item.resolution,
      evidenceIds: item.evidenceIds,
      correctionIds: item.correctionIds
    })) : snapshot?.reflections ?? [],
    corrections: "corrections" in input ? input.corrections.map((item) => ({
      role: "correction" as const,
      id: item.correctionId,
      reflectionId: item.reflectionId,
      targetType: item.targetType,
      targetId: item.targetId,
      summary: item.summary,
      evidenceIds: item.evidenceIds
    })) : snapshot?.corrections ?? []
  };
}

function reflectionNeeds(surface: GateSurface): ReflectionNeed[] {
  const needs: ReflectionNeed[] = [];
  if (surface.hasEvidenceSurface) {
    for (const validation of surface.validations) {
      if (validation.status === "failed" || validation.status === "blocked") {
        needs.push({
          triggerType: "validation_failure",
          triggerId: validation.id,
          reason: validation.summary ?? validation.status,
          suggestedFix: `fix validation ${validation.id} and rerun it`
        });
      }
    }
    for (const feedback of surface.feedback) {
      if (feedback.severity === "blocking" || feedback.decision === "fix_now") {
        needs.push({
          triggerType: "feedback",
          triggerId: feedback.id,
          reason: feedback.summary,
          suggestedFix: `triage and close feedback ${feedback.id} with regression evidence`
        });
      }
    }
  }
  if (surface.hasTrajectorySurface) {
    for (const finding of surface.trajectoryFindings) {
      if (finding.severity === "major" || finding.severity === "blocking") {
        needs.push({
          triggerType: "trajectory_finding",
          triggerId: finding.id,
          reason: finding.summary,
          suggestedFix: `correct trajectory finding ${finding.id}`
        });
      }
    }
    for (const intent of surface.intents) {
      if (intent.mismatch && (intent.mismatch.severity === "major" || intent.mismatch.severity === "blocking")) {
        needs.push({
          triggerType: "intent_mismatch",
          triggerId: intent.id,
          reason: intent.mismatch.summary,
          suggestedFix: `re-align behavior with intent ${intent.id}`
        });
      }
    }
  }
  if (surface.hasContractSurface) {
    for (const violation of surface.contractViolations) {
      if (violation.severity === "major" || violation.severity === "blocking") {
        needs.push({
          triggerType: "contract_violation",
          triggerId: violation.id,
          reason: violation.reason,
          suggestedFix: violation.suggestedFix
        });
      }
    }
  }
  return needs;
}

function hasResolvedReflection(surface: GateSurface, triggerType: ReflectionNeed["triggerType"], triggerId: string): boolean {
  const reflection = surface.reflections.find((item) => item.triggerType === triggerType && item.triggerId === triggerId);
  if (!reflection || reflection.status !== "resolved" || reflection.evidenceIds.length === 0 || reflection.correctionIds.length === 0) return false;
  return reflection.correctionIds.every((id) => surface.corrections.some((correction) => correction.id === id && correction.evidenceIds.length > 0));
}

function blocker(code: string, targetId: string, message: string, traceType: string, evidenceIds: string[] = [], fix?: string, expectationMessage?: string): GateBlocker {
  return {
    code,
    message,
    expectationMessage,
    traceRef: `${traceType}:${targetId}`,
    evidenceIds,
    fix
  };
}

function result(name: FineCheckName, blockers: string[], hints: string[]): GateCheckResult {
  return { name, status: blockers.length > 0 ? "failed" : "passed", blockers, hints };
}

function fail(name: FineCheckName, blockers: string[], hints: string[]): GateCheckResult {
  return { name, status: "failed", blockers, hints };
}

function isTrace(input: AgentDOM | AgentTrace): input is AgentTrace {
  return "schemaVersion" in input;
}

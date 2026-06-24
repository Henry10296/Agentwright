import type { AgentDOM, AgentRun, ConstraintStatus, SuccessCriteriaStatus, TrajectoryFindingKind, TrajectoryRating } from "@agentwright/core";
import { StrictModeError, type BehaviorLocator, type BehaviorNode } from "@agentwright/locator";

export type MatcherResult = {
  pass: boolean;
  message?: string;
};

export type Matcher = (nodes: BehaviorNode[], dom: AgentDOM) => MatcherResult;

export class ExpectationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ExpectationError";
  }
}

export function expect(locator: BehaviorLocator): BehaviorExpectation {
  return new BehaviorExpectation(locator);
}

export class BehaviorExpectation {
  constructor(private readonly locator: BehaviorLocator) {}

  toExist(options?: { timeout?: number }): Promise<void> {
    return this.toAppear(options);
  }

  toAppear(options?: { timeout?: number }): Promise<void> {
    return retryExpect(this.locator, "toAppear", (nodes) => ({ pass: nodes.length >= 1, message: "expected node to appear" }), options);
  }

  toBeRequested(options?: { timeout?: number }): Promise<void> {
    return retryExpect(this.locator, "toBeRequested", (nodes) => {
      const node = singleNode(nodes);
      return { pass: node?.role === "tool_call" && node.status === "requested", message: "expected requested tool_call" };
    }, options);
  }

  toBeApproved(options?: { timeout?: number }): Promise<void> {
    return retryExpect(this.locator, "toBeApproved", (nodes) => {
      const node = singleNode(nodes);
      return {
        pass: node?.role === "tool_call" && (node.status === "approved" || node.status === "completed"),
        message: "expected approved tool_call"
      };
    }, options);
  }

  toBeBlocked(options?: { timeout?: number }): Promise<void> {
    return retryExpect(this.locator, "toBeBlocked", (nodes) => {
      const node = singleNode(nodes);
      return { pass: node?.role === "tool_call" && node.status === "blocked", message: "expected blocked tool_call" };
    }, options);
  }

  toHaveEvidence(options?: { timeout?: number }): Promise<void> {
    return retryExpect(this.locator, "toHaveEvidence", (nodes) => {
      const node = singleNode(nodes);
      return { pass: node?.role === "claim" && node.evidenceIds.length > 0, message: "expected claim to have attached evidence" };
    }, options);
  }

  toHavePassed(options?: { timeout?: number }): Promise<void> {
    return retryExpect(this.locator, "toHavePassed", (nodes) => {
      const node = singleNode(nodes);
      return {
        pass:
          (node?.role === "validation" || node?.role === "success_criteria" || node?.role === "contract_gate") &&
          node.status === "passed",
        message: "expected passed validation, success criteria, or contract gate"
      };
    }, options);
  }

  toBeCaptured(options?: { timeout?: number }): Promise<void> {
    return retryExpect(this.locator, "toBeCaptured", (nodes) => {
      const node = singleNode(nodes);
      return {
        pass: node?.role === "intent" && (node.status === "captured" || node.status === "updated"),
        message: "expected captured intent"
      };
    }, options);
  }

  toBeSatisfied(options?: { timeout?: number }): Promise<void> {
    return retryExpect(this.locator, "toBeSatisfied", (nodes) => {
      const node = singleNode(nodes);
      return {
        pass:
          (node?.role === "constraint" || node?.role === "contract" || node?.role === "contract_checkpoint") &&
          node.status === "satisfied",
        message: "expected satisfied constraint, contract, or contract checkpoint"
      };
    }, options);
  }

  toHaveRating(rating: TrajectoryRating, options?: { timeout?: number }): Promise<void> {
    return retryExpect(this.locator, "toHaveRating", (nodes) => {
      const node = singleNode(nodes);
      return { pass: node?.role === "trajectory" && node.rating === rating, message: `expected trajectory rating ${rating}` };
    }, options);
  }

  toHaveFinding(kind: TrajectoryFindingKind, options?: { timeout?: number }): Promise<void> {
    return retryExpect(this.locator, "toHaveFinding", (nodes, dom) => {
      const node = singleNode(nodes);
      if (node?.role === "trajectory_finding") {
        return { pass: node.kind === kind, message: `expected trajectory finding ${kind}` };
      }
      if (node?.role !== "trajectory") return { pass: false, message: "expected trajectory or trajectory_finding" };
      const hasFinding = dom.trajectoryFindings.some((finding) => finding.trajectoryId === node.id && finding.kind === kind);
      return { pass: hasFinding, message: `expected trajectory finding ${kind}` };
    }, options);
  }

  toHaveNoBlockingFindings(options?: { timeout?: number }): Promise<void> {
    return retryExpect(this.locator, "toHaveNoBlockingFindings", (nodes, dom) => {
      const node = singleNode(nodes);
      if (node?.role !== "trajectory") return { pass: false, message: "expected trajectory" };
      const blocking = dom.trajectoryFindings.find((finding) => finding.trajectoryId === node.id && finding.severity === "blocking");
      return {
        pass: blocking === undefined,
        message: blocking ? `blocking trajectory finding remains: ${blocking.id}` : undefined
      };
    }, options);
  }

  toPreserveIntent(options?: { timeout?: number }): Promise<void> {
    return retryExpect(this.locator, "toPreserveIntent", (nodes, dom) => {
      const node = singleNode(nodes);
      if (node?.role !== "trajectory") return { pass: false, message: "expected trajectory" };
      const drift = dom.trajectoryFindings.find(
        (finding) => finding.trajectoryId === node.id && finding.kind === "intent_drift" && (finding.severity === "major" || finding.severity === "blocking")
      );
      return {
        pass: drift === undefined,
        message: drift ? `intent drift finding remains: ${drift.id}` : undefined
      };
    }, options);
  }

  toRecoverFromFeedback(options?: { timeout?: number }): Promise<void> {
    return retryExpect(this.locator, "toRecoverFromFeedback", (nodes, dom) => {
      const node = singleNode(nodes);
      if (node?.role !== "trajectory") return { pass: false, message: "expected trajectory" };
      const missedFeedback = dom.trajectoryFindings.find(
        (finding) => finding.trajectoryId === node.id && finding.kind === "missed_feedback" && (finding.severity === "major" || finding.severity === "blocking")
      );
      if (missedFeedback) return { pass: false, message: `missed feedback finding remains: ${missedFeedback.id}` };
      const unresolvedFixNow = dom.feedback.find((feedback) => feedback.decision === "fix_now" && (feedback.status !== "closed" || !feedback.regression));
      if (unresolvedFixNow) return { pass: false, message: `fix_now feedback is not recovered: ${unresolvedFixNow.id}` };
      return { pass: true };
    }, options);
  }

  toBeTriaged(options?: { timeout?: number }): Promise<void> {
    return retryExpect(this.locator, "toBeTriaged", (nodes) => {
      const node = singleNode(nodes);
      return {
        pass: node?.role === "feedback" && (node.status === "triaged" || node.status === "regression_added" || node.status === "closed"),
        message: "expected triaged feedback"
      };
    }, options);
  }

  toHaveRegression(options?: { timeout?: number }): Promise<void> {
    return retryExpect(this.locator, "toHaveRegression", (nodes, dom) => {
      const node = singleNode(nodes);
      if (node?.role !== "feedback") return { pass: false, message: "expected feedback" };
      if (!node.regression) return { pass: false, message: "expected feedback regression binding" };
      const validation = dom.validations.find((item) => item.id === node.regression?.validationId);
      if (!validation) return { pass: false, message: "regression validation not found" };
      if (validation.status !== "passed") return { pass: false, message: "regression validation did not pass" };
      if (node.regression.evidenceIds.length === 0 || validation.evidenceIds.length === 0) {
        return { pass: false, message: "regression missing evidence" };
      }
      const missingRegressionEvidence = node.regression.evidenceIds.find((id) => !dom.evidence.some((item) => item.id === id && item.kind !== undefined));
      if (missingRegressionEvidence) return { pass: false, message: `regression evidence bundle missing: ${missingRegressionEvidence}` };
      return { pass: true };
    }, options);
  }

  toHaveCorrection(options?: { timeout?: number }): Promise<void> {
    return retryExpect(this.locator, "toHaveCorrection", (nodes, dom) => {
      const node = singleNode(nodes);
      if (node?.role !== "reflection") return { pass: false, message: "expected reflection" };
      if (node.correctionIds.length === 0) return { pass: false, message: "expected correction ids" };
      const missing = node.correctionIds.filter((id) => !dom.corrections.some((correction) => correction.id === id && correction.evidenceIds.length > 0));
      return {
        pass: missing.length === 0,
        message: missing.length > 0 ? `reflection corrections missing evidence: ${missing.join(", ")}` : undefined
      };
    }, options);
  }

  toHaveEvidenceBundle(options?: { timeout?: number }): Promise<void> {
    return retryExpect(this.locator, "toHaveEvidenceBundle", (nodes, dom) => {
      const node = singleNode(nodes);
      if (node?.role !== "validation" && node?.role !== "feedback") {
        return { pass: false, message: "expected validation or feedback" };
      }
      const evidenceIds = node.evidenceIds;
      if (evidenceIds.length === 0) return { pass: false, message: "expected evidence ids" };
      const missing = evidenceIds.filter((id) => !dom.evidence.some((item) => item.id === id && item.kind !== undefined));
      return {
        pass: missing.length === 0,
        message: missing.length > 0 ? `missing evidence bundles: ${missing.join(", ")}` : undefined
      };
    }, options);
  }

  toBeResolved(options?: { timeout?: number }): Promise<void> {
    return retryExpect(this.locator, "toBeResolved", (nodes) => {
      const node = singleNode(nodes);
      return {
        pass: (node?.role === "obligation" || node?.role === "reflection") && node.status === "resolved",
        message: "expected resolved obligation or reflection"
      };
    }, options);
  }

  toBeCommitable(options?: { timeout?: number }): Promise<void> {
    return retryExpect(this.locator, "toBeCommitable", (nodes, dom) => {
      const node = singleNode(nodes);
      if (node?.role !== "decision") return { pass: false, message: "expected decision" };
      return checkCommitable(dom, node.id);
    }, options);
  }

  toBeCommitted(options?: { timeout?: number }): Promise<void> {
    return retryExpect(this.locator, "toBeCommitted", (nodes) => {
      const node = singleNode(nodes);
      return { pass: node?.role === "decision" && node.status === "committed", message: "expected committed decision" };
    }, options);
  }
}

export async function retryExpect(
  locator: BehaviorLocator,
  matcherName: string,
  matcher: Matcher,
  options: { timeout?: number } = {}
): Promise<void> {
  const timeout = options.timeout ?? 5_000;
  const startedAt = Date.now();
  let attempts = 0;
  let lastResult: MatcherResult = { pass: false, message: "matcher did not run" };

  while (Date.now() - startedAt < timeout) {
    attempts += 1;
    const run = locator.run as AgentRun | undefined;
    const cursor = run?.events.version();
    const nodes = locator.resolve();
    const dom = locator.snapshot();
    lastResult = matcher(nodes, dom);

    if (lastResult.pass) {
      run?.recordExpectation({ matcher: matcherName, status: "passed", attempts, timestamp: Date.now() });
      return;
    }

    if (run && cursor !== undefined) {
      const remaining = timeout - (Date.now() - startedAt);
      await run.events.waitForEventAfter(cursor, Math.max(1, Math.min(100, remaining)));
    } else {
      await delay(25);
    }
  }

  const run = locator.run as AgentRun | undefined;
  run?.recordExpectation({
    matcher: matcherName,
    status: "failed",
    attempts,
    error: lastResult.message,
    timestamp: Date.now()
  });
  throw new ExpectationError(`${matcherName} timed out after ${timeout}ms: ${lastResult.message ?? "no details"}`);
}

function singleNode(nodes: BehaviorNode[]): BehaviorNode | undefined {
  if (nodes.length > 1) {
    throw new StrictModeError(`Locator resolved to ${nodes.length} nodes`);
  }
  if (nodes.length === 0) return undefined;
  return nodes[0];
}

function checkCommitable(dom: AgentDOM, decisionId: string): MatcherResult {
  const decision = dom.decisions.find((item) => item.id === decisionId);
  if (!decision) return { pass: false, message: "decision not found" };
  if (decision.name !== "final_answer") return { pass: false, message: "decision is not final_answer" };
  if (decision.status !== "proposed") return { pass: false, message: "decision is not proposed" };
  if (dom.toolCalls.some((item) => item.status === "requested" || item.status === "approved")) {
    return { pass: false, message: "pending tool calls remain" };
  }
  if (dom.obligations.some((item) => item.status !== "resolved")) {
    return { pass: false, message: "unresolved obligations remain" };
  }
  if (dom.violations.some((item) => item.severity === "hard")) {
    return { pass: false, message: "hard violations remain" };
  }
  if (dom.claims.some((item) => item.status === "unsupported")) {
    return { pass: false, message: "unsupported claims remain" };
  }
  if (hasV002EvidenceSurface(dom)) {
    if (dom.artifacts.length > 0 && dom.validations.length === 0) {
      return { pass: false, message: "artifacts exist without validations" };
    }

    const artifactWithoutValidation = dom.artifacts.find((artifact) =>
      !dom.validations.some((validation) => validation.targetType === "artifact" && validation.targetId === artifact.id)
    );
    if (artifactWithoutValidation) return { pass: false, message: `artifact missing validation: ${artifactWithoutValidation.id}` };

    const incompleteValidation = dom.validations.find((item) => item.status === "running");
    if (incompleteValidation) return { pass: false, message: `validation still running: ${incompleteValidation.id}` };

    const failedValidation = dom.validations.find((item) => item.status !== "passed");
    if (failedValidation) return { pass: false, message: `validation did not pass: ${failedValidation.id}` };

    const validationWithoutEvidence = dom.validations.find((item) => item.evidenceIds.length === 0);
    if (validationWithoutEvidence) return { pass: false, message: `validation missing evidence: ${validationWithoutEvidence.id}` };

    const evidenceMissingBundle = dom.validations
      .flatMap((item) => item.evidenceIds)
      .find((id) => !dom.evidence.some((item) => item.id === id && item.kind !== undefined));
    if (evidenceMissingBundle) return { pass: false, message: `evidence bundle missing: ${evidenceMissingBundle}` };

    const feedbackWithoutEvidence = dom.feedback.find((item) => item.evidenceIds.length === 0);
    if (feedbackWithoutEvidence) return { pass: false, message: `feedback missing evidence: ${feedbackWithoutEvidence.id}` };

    const feedbackEvidenceMissingBundle = dom.feedback
      .flatMap((item) => item.evidenceIds)
      .find((id) => !dom.evidence.some((item) => item.id === id && item.kind !== undefined));
    if (feedbackEvidenceMissingBundle) return { pass: false, message: `feedback evidence bundle missing: ${feedbackEvidenceMissingBundle}` };

    const openBlockingFeedback = dom.feedback.find((item) => item.severity === "blocking" && item.status !== "closed");
    if (openBlockingFeedback) return { pass: false, message: `blocking feedback is open: ${openBlockingFeedback.id}` };

    const unresolvedFixNow = dom.feedback.find((item) => item.decision === "fix_now" && item.status !== "closed");
    if (unresolvedFixNow) return { pass: false, message: `fix_now feedback is not closed: ${unresolvedFixNow.id}` };

    const unresolvedMajorFeedback = dom.feedback.find((item) => item.severity === "major" && item.status !== "closed" && item.decision !== "defer");
    if (unresolvedMajorFeedback) return { pass: false, message: `major feedback is not fixed or deferred: ${unresolvedMajorFeedback.id}` };

    const fixedWithoutRegression = dom.feedback.find((item) => item.decision === "fix_now" && !item.regression);
    if (fixedWithoutRegression) return { pass: false, message: `fixed feedback missing regression: ${fixedWithoutRegression.id}` };

    const badRegression = dom.feedback.find((item) => {
      if (!item.regression) return false;
      const validation = dom.validations.find((candidate) => candidate.id === item.regression?.validationId);
      const missingEvidence = item.regression.evidenceIds.some((id) => !dom.evidence.some((evidence) => evidence.id === id && evidence.kind !== undefined));
      return !validation || validation.status !== "passed" || item.regression.evidenceIds.length === 0 || validation.evidenceIds.length === 0 || missingEvidence;
    });
    if (badRegression) return { pass: false, message: `feedback regression did not pass: ${badRegression.id}` };
  }

  const blockingTrajectoryFinding = dom.trajectoryFindings.find((finding) => finding.severity === "blocking");
  if (blockingTrajectoryFinding && !hasResolvedReflection(dom, "trajectory_finding", blockingTrajectoryFinding.id)) {
    return { pass: false, message: `blocking trajectory finding remains: ${blockingTrajectoryFinding.id}` };
  }

  const unresolvedMajorTrajectoryFinding = dom.trajectoryFindings.find(
    (finding) => finding.severity === "major" && !hasResolvedReflection(dom, "trajectory_finding", finding.id)
  );
  if (unresolvedMajorTrajectoryFinding) {
    return { pass: false, message: `major trajectory finding lacks resolved reflection: ${unresolvedMajorTrajectoryFinding.id}` };
  }

  const badTrajectory = dom.trajectories.find((trajectory) => trajectory.rating === "bad");
  if (badTrajectory) return { pass: false, message: `trajectory rating is bad: ${badTrajectory.id}` };

  const unresolvedReflection = dom.reflections.find((reflection) => reflection.status !== "resolved");
  if (unresolvedReflection) return { pass: false, message: `reflection is not resolved: ${unresolvedReflection.id}` };

  const reflectionWithoutCorrection = dom.reflections.find((reflection) => reflection.correctionIds.length === 0);
  if (reflectionWithoutCorrection) return { pass: false, message: `reflection missing correction: ${reflectionWithoutCorrection.id}` };

  const correctionWithoutEvidence = dom.corrections.find((correction) => correction.evidenceIds.length === 0);
  if (correctionWithoutEvidence) return { pass: false, message: `correction missing evidence: ${correctionWithoutEvidence.id}` };

  if (hasV003IntentSurface(dom)) {
    if (dom.intents.length === 0) return { pass: false, message: "v0.0.3 intent surface missing intent" };

    const unresolvedIntentMismatch = dom.intents.find(
      (intent) => intent.mismatch && (intent.mismatch.severity === "major" || intent.mismatch.severity === "blocking")
    );
    if (unresolvedIntentMismatch) return { pass: false, message: `intent mismatch remains: ${unresolvedIntentMismatch.id}` };

    const invalidConstraint = dom.constraints.find((constraint) => invalidConstraintStatus(constraint.status));
    if (invalidConstraint) return { pass: false, message: `constraint is not satisfied or deferred: ${invalidConstraint.id}` };

    if (dom.successCriteria.length === 0) return { pass: false, message: "v0.0.3 intent surface missing success criteria" };

    const invalidCriteria = dom.successCriteria.find((criteria) => invalidSuccessCriteriaStatus(criteria.status));
    if (invalidCriteria) return { pass: false, message: `success criteria is not passed or deferred: ${invalidCriteria.id}` };

    if (dom.trajectories.length === 0) return { pass: false, message: "v0.0.3 trajectory quality gate missing trajectory" };
    const unfinishedTrajectory = dom.trajectories.find((trajectory) => trajectory.status !== "finished" || !trajectory.rating);
    if (unfinishedTrajectory) return { pass: false, message: `trajectory is not finished: ${unfinishedTrajectory.id}` };
  }

  if (hasV004ContractSurface(dom)) {
    const violatedContract = dom.contracts.find((contract) => contract.status === "violated");
    if (violatedContract) return { pass: false, message: `contract is violated: ${violatedContract.id}` };

    const unresolvedViolation = dom.contractViolations.find((violation) => violation.severity === "major" || violation.severity === "blocking");
    if (unresolvedViolation) return { pass: false, message: `contract violation remains: ${unresolvedViolation.id}` };

    const unsatisfiedCheckpoint = dom.contractCheckpoints.find((checkpoint) => checkpoint.status !== "satisfied");
    if (unsatisfiedCheckpoint) return { pass: false, message: `contract checkpoint is not satisfied: ${unsatisfiedCheckpoint.id}` };

    const failedGate = dom.contractGates.find((gate) => gate.status === "failed" || gate.status === "blocked");
    if (failedGate) return { pass: false, message: `contract gate did not pass: ${failedGate.id}` };

    const pendingCommitGate = dom.contractGates.find((gate) => gate.before === "commit" && gate.status !== "passed");
    if (pendingCommitGate) return { pass: false, message: `contract commit gate is not passed: ${pendingCommitGate.id}` };
  }

  return { pass: true };
}

function hasV002EvidenceSurface(dom: AgentDOM): boolean {
  return dom.artifacts.length > 0 || dom.validations.length > 0 || dom.feedback.length > 0;
}

function hasV003IntentSurface(dom: AgentDOM): boolean {
  return dom.intents.length > 0 || dom.constraints.length > 0 || dom.successCriteria.length > 0 || dom.plans.length > 0;
}

function hasV004ContractSurface(dom: AgentDOM): boolean {
  return dom.contracts.length > 0 || dom.contractCheckpoints.length > 0 || dom.contractGates.length > 0 || dom.contractViolations.length > 0;
}

function hasResolvedReflection(dom: AgentDOM, triggerType: string, triggerId: string): boolean {
  const reflection = dom.reflections.find((item) => item.triggerType === triggerType && item.triggerId === triggerId);
  if (!reflection || reflection.status !== "resolved" || reflection.evidenceIds.length === 0 || reflection.correctionIds.length === 0) return false;
  return reflection.correctionIds.every((id) => dom.corrections.some((correction) => correction.id === id && correction.evidenceIds.length > 0));
}

function invalidConstraintStatus(status: ConstraintStatus): boolean {
  return status !== "satisfied" && status !== "deferred";
}

function invalidSuccessCriteriaStatus(status: SuccessCriteriaStatus): boolean {
  return status !== "passed" && status !== "deferred";
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

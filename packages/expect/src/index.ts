import { evaluateCommitReadiness, formatCommitExpectation, type AgentDOM, type AgentRun, type TrajectoryFindingKind, type TrajectoryRating } from "@agentwright/core";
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
  const result = evaluateCommitReadiness(dom, decisionId);
  if (result.status === "passed") return { pass: true };
  return { pass: false, message: result.blockers[0] ? formatCommitExpectation(result.blockers[0]) : "commit readiness gate failed" };
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

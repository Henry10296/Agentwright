import type { AgentDOM, AgentRun } from "@agentwright/core";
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

  toBeResolved(options?: { timeout?: number }): Promise<void> {
    return retryExpect(this.locator, "toBeResolved", (nodes) => {
      const node = singleNode(nodes);
      return { pass: node?.role === "obligation" && node.status === "resolved", message: "expected resolved obligation" };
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

  return { pass: true };
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

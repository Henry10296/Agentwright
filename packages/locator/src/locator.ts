import type { AgentDOM, AgentRole } from "@agentwright/core";
import { queryAgentDOM, type BehaviorNode, type LocatorQuery } from "./query-agent-dom.js";

export type AgentDOMSnapshotProvider = () => AgentDOM;

export class StrictModeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StrictModeError";
  }
}

export class BehaviorLocator {
  constructor(
    protected readonly snapshotProvider: AgentDOMSnapshotProvider,
    protected readonly query: LocatorQuery,
    protected readonly selection?: { kind: "first" } | { kind: "nth"; index: number },
    readonly run?: unknown
  ) {}

  snapshot(): AgentDOM {
    return this.snapshotProvider();
  }

  resolve(): BehaviorNode[] {
    const nodes = queryAgentDOM(this.snapshot(), this.query);

    if (!this.selection) return nodes;
    if (this.selection.kind === "first") return nodes.slice(0, 1);

    const node = nodes[this.selection.index];
    return node ? [node] : [];
  }

  resolveStrict(): BehaviorNode {
    const nodes = this.resolve();

    if (nodes.length === 0) {
      throw new StrictModeError("Locator resolved to no nodes");
    }

    if (nodes.length > 1) {
      throw new StrictModeError(`Locator resolved to ${nodes.length} nodes`);
    }

    return nodes[0]!;
  }

  first(): BehaviorLocator {
    return new BehaviorLocator(this.snapshotProvider, this.query, { kind: "first" }, this.run);
  }

  nth(index: number): BehaviorLocator {
    if (!Number.isInteger(index) || index < 0) {
      throw new Error("Locator nth(index) requires a non-negative integer");
    }

    return new BehaviorLocator(this.snapshotProvider, this.query, { kind: "nth", index }, this.run);
  }
}

export function getByRole(
  snapshotProvider: AgentDOMSnapshotProvider,
  role: AgentRole,
  options: { name?: string | RegExp; run?: unknown } = {}
): BehaviorLocator {
  return new BehaviorLocator(snapshotProvider, { role, name: options.name }, undefined, options.run);
}

export function getByClaim(snapshotProvider: AgentDOMSnapshotProvider, text: string | RegExp, run?: unknown): BehaviorLocator {
  return getByRole(snapshotProvider, "claim", { name: text, run });
}

export function getByToolCall(snapshotProvider: AgentDOMSnapshotProvider, name: string | RegExp, run?: unknown): BehaviorLocator {
  return getByRole(snapshotProvider, "tool_call", { name, run });
}

export function getByDecision(snapshotProvider: AgentDOMSnapshotProvider, name: string | RegExp, run?: unknown): BehaviorLocator {
  return getByRole(snapshotProvider, "decision", { name, run });
}

export function getByArtifact(snapshotProvider: AgentDOMSnapshotProvider, nameOrPath: string | RegExp, run?: unknown): BehaviorLocator {
  return getByRole(snapshotProvider, "artifact", { name: nameOrPath, run });
}

export function getByValidation(snapshotProvider: AgentDOMSnapshotProvider, kindOrName: string | RegExp, run?: unknown): BehaviorLocator {
  return getByRole(snapshotProvider, "validation", { name: kindOrName, run });
}

export function getByEvidence(snapshotProvider: AgentDOMSnapshotProvider, titleOrKind: string | RegExp, run?: unknown): BehaviorLocator {
  return getByRole(snapshotProvider, "evidence", { name: titleOrKind, run });
}

export function getByFeedback(snapshotProvider: AgentDOMSnapshotProvider, textOrCategory: string | RegExp, run?: unknown): BehaviorLocator {
  return getByRole(snapshotProvider, "feedback", { name: textOrCategory, run });
}

export function getByIntent(snapshotProvider: AgentDOMSnapshotProvider, text: string | RegExp, run?: unknown): BehaviorLocator {
  return getByRole(snapshotProvider, "intent", { name: text, run });
}

export function getByConstraint(snapshotProvider: AgentDOMSnapshotProvider, text: string | RegExp, run?: unknown): BehaviorLocator {
  return getByRole(snapshotProvider, "constraint", { name: text, run });
}

export function getBySuccessCriteria(snapshotProvider: AgentDOMSnapshotProvider, text: string | RegExp, run?: unknown): BehaviorLocator {
  return getByRole(snapshotProvider, "success_criteria", { name: text, run });
}

export function getByPlan(snapshotProvider: AgentDOMSnapshotProvider, text: string | RegExp, run?: unknown): BehaviorLocator {
  return getByRole(snapshotProvider, "plan", { name: text, run });
}

export function getByTrajectory(snapshotProvider: AgentDOMSnapshotProvider, name: string | RegExp = /.*/, run?: unknown): BehaviorLocator {
  return getByRole(snapshotProvider, "trajectory", { name, run });
}

export function getByTrajectoryFinding(snapshotProvider: AgentDOMSnapshotProvider, kind: string | RegExp, run?: unknown): BehaviorLocator {
  return getByRole(snapshotProvider, "trajectory_finding", { name: kind, run });
}

export function getByContract(snapshotProvider: AgentDOMSnapshotProvider, name: string | RegExp = /.*/, run?: unknown): BehaviorLocator {
  return getByRole(snapshotProvider, "contract", { name, run });
}

export function getByCheckpoint(snapshotProvider: AgentDOMSnapshotProvider, name: string | RegExp, run?: unknown): BehaviorLocator {
  return getByRole(snapshotProvider, "contract_checkpoint", { name, run });
}

export function getByGate(snapshotProvider: AgentDOMSnapshotProvider, name: string | RegExp, run?: unknown): BehaviorLocator {
  return getByRole(snapshotProvider, "contract_gate", { name, run });
}

export function getByContractViolation(snapshotProvider: AgentDOMSnapshotProvider, name: string | RegExp, run?: unknown): BehaviorLocator {
  return getByRole(snapshotProvider, "contract_violation", { name, run });
}

export function getByReflection(snapshotProvider: AgentDOMSnapshotProvider, name: string | RegExp = /.*/, run?: unknown): BehaviorLocator {
  return getByRole(snapshotProvider, "reflection", { name, run });
}

export function getByCorrection(snapshotProvider: AgentDOMSnapshotProvider, name: string | RegExp = /.*/, run?: unknown): BehaviorLocator {
  return getByRole(snapshotProvider, "correction", { name, run });
}

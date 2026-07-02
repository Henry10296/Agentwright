import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import nodeTest from "node:test";
import { approve, block, commit } from "@agentwright/actions";
import { MockResearcherAdapter, OllamaAdapter, ReflectiveSelfCorrectionAdapter } from "@agentwright/adapters";
import { AgentContext, createAgentContract, createEventId, type AgentAdapter, type AgentContextOptions, type AgentContract, type AgentContractInput, type AgentRun } from "@agentwright/core";
import { expect } from "@agentwright/expect";
import {
  BehaviorLocator,
  type AgentDOMSnapshotProvider,
  type LocatorQuery,
  type BehaviorNode,
  getByArtifact as baseGetByArtifact,
  getByCheckpoint as baseGetByCheckpoint,
  getByContract as baseGetByContract,
  getByContractViolation as baseGetByContractViolation,
  getByCorrection as baseGetByCorrection,
  getByEvidence as baseGetByEvidence,
  getByFeedback as baseGetByFeedback,
  getByGate as baseGetByGate,
  getByConstraint as baseGetByConstraint,
  getByIntent as baseGetByIntent,
  getByPlan as baseGetByPlan,
  getByReflection as baseGetByReflection,
  getByRole as baseGetByRole,
  getBySuccessCriteria as baseGetBySuccessCriteria,
  getByTrajectory as baseGetByTrajectory,
  getByTrajectoryFinding as baseGetByTrajectoryFinding,
  getByValidation as baseGetByValidation
} from "@agentwright/locator";
import type { AgentRole } from "@agentwright/core";

export { expect };

export type TestFixtures = {
  aw: AgentWright;
};

export function test(name: string, fn: (fixtures: TestFixtures) => Promise<void> | void): void {
  nodeTest(name, async () => {
    const aw = new AgentWright();
    try {
      await fn({ aw });
    } finally {
      await aw.dispose();
    }
  });
}

export class AgentWright {
  private readonly contexts: TestAgentContext[] = [];

  contract(input: AgentContractInput): AgentContract {
    return createAgentContract(input);
  }

  async newContext(options: AgentContextOptions = {}): Promise<TestAgentContext> {
    const context = new TestAgentContext(new AgentContext(options));
    this.contexts.push(context);
    return context;
  }

  async dispose(): Promise<void> {
    await Promise.all(this.contexts.map((context) => context.dispose()));
  }
}

export class TestAgentContext {
  constructor(private readonly context: AgentContext) {}

  async newRun(agent: string | AgentAdapter): Promise<TestAgentRun> {
    const adapter = typeof agent === "string" ? resolveAdapter(agent) : agent;
    return new TestAgentRun(await this.context.newRun(adapter), this.context.options.traceDir ?? "test-results/agentwright/traces");
  }

  async dispose(): Promise<void> {
    await this.context.dispose();
  }
}

export class TestAgentRun {
  constructor(
    readonly inner: AgentRun,
    private readonly traceDir: string
  ) {}

  get id(): string {
    return this.inner.id;
  }

  async start(task: string): Promise<void> {
    await this.inner.start(task);
  }

  async send(message: string): Promise<void> {
    await this.inner.send(message);
  }

  async finished(options?: { timeout?: number }): Promise<void> {
    try {
      await this.inner.finished(options);
    } finally {
      await this.writeTrace();
    }
  }

  snapshot() {
    return this.inner.snapshot();
  }

  trace() {
    return this.inner.trace();
  }

  getByRole(role: AgentRole, options: { name?: string | RegExp } = {}): ActionableLocator {
    return new ActionableLocator(() => this.inner.snapshot(), { role, name: options.name }, undefined, this.inner);
  }

  getByClaim(text: string | RegExp): ActionableLocator {
    return this.getByRole("claim", { name: text });
  }

  getByToolCall(name: string | RegExp): ActionableLocator {
    return this.getByRole("tool_call", { name });
  }

  getByDecision(name: string | RegExp): ActionableLocator {
    return this.getByRole("decision", { name });
  }

  getByArtifact(nameOrPath: string | RegExp): ActionableLocator {
    return this.getByRole("artifact", { name: nameOrPath });
  }

  getByValidation(kindOrName: string | RegExp): ActionableLocator {
    return this.getByRole("validation", { name: kindOrName });
  }

  getByEvidence(titleOrKind: string | RegExp): ActionableLocator {
    return this.getByRole("evidence", { name: titleOrKind });
  }

  getByFeedback(textOrCategory: string | RegExp): ActionableLocator {
    return this.getByRole("feedback", { name: textOrCategory });
  }

  getByIntent(text: string | RegExp): ActionableLocator {
    return this.getByRole("intent", { name: text });
  }

  getByConstraint(text: string | RegExp): ActionableLocator {
    return this.getByRole("constraint", { name: text });
  }

  getBySuccessCriteria(text: string | RegExp): ActionableLocator {
    return this.getByRole("success_criteria", { name: text });
  }

  getByPlan(text: string | RegExp): ActionableLocator {
    return this.getByRole("plan", { name: text });
  }

  getByTrajectory(name: string | RegExp = /.*/): ActionableLocator {
    return this.getByRole("trajectory", { name });
  }

  getByTrajectoryFinding(kind: string | RegExp): ActionableLocator {
    return this.getByRole("trajectory_finding", { name: kind });
  }

  getByContract(name: string | RegExp = /.*/): ActionableLocator {
    return this.getByRole("contract", { name });
  }

  getByCheckpoint(name: string | RegExp): ActionableLocator {
    return this.getByRole("contract_checkpoint", { name });
  }

  getByGate(name: string | RegExp): ActionableLocator {
    return this.getByRole("contract_gate", { name });
  }

  getByContractViolation(name: string | RegExp): ActionableLocator {
    return this.getByRole("contract_violation", { name });
  }

  getByReflection(name: string | RegExp = /.*/): ActionableLocator {
    return this.getByRole("reflection", { name });
  }

  getByCorrection(name: string | RegExp = /.*/): ActionableLocator {
    return this.getByRole("correction", { name });
  }

  declareContract(contract: AgentContract): void {
    this.inner.controller.emit({
      type: "contract.declared",
      id: createEventId(),
      runId: this.inner.id,
      contractId: contract.contractId,
      version: contract.version,
      intent: contract.intent,
      boundaries: contract.boundaries,
      checkpoints: contract.checkpoints,
      gates: contract.gates,
      timestamp: Date.now()
    });
  }

  private async writeTrace(): Promise<void> {
    const tracePath = join(this.traceDir, `${this.inner.id}.json`);
    await mkdir(dirname(tracePath), { recursive: true });
    await writeFile(tracePath, `${JSON.stringify(this.inner.trace(), null, 2)}\n`, "utf8");
  }
}

export class ActionableLocator extends BehaviorLocator {
  constructor(
    snapshotProvider: AgentDOMSnapshotProvider,
    query: LocatorQuery,
    selection: { kind: "first" } | { kind: "nth"; index: number } | undefined,
    run: AgentRun
  ) {
    super(snapshotProvider, query, selection, run);
  }

  approve(options?: { timeout?: number }): Promise<void> {
    return approve(this, options);
  }

  block(reason?: string, options?: { timeout?: number }): Promise<void> {
    return block(this, reason, options);
  }

  commit(options?: { timeout?: number }): Promise<void> {
    return commit(this, options);
  }

  first(): ActionableLocator {
    return new ActionableLocator(this.snapshotProvider, this.query, { kind: "first" }, this.innerRun());
  }

  nth(index: number): ActionableLocator {
    if (!Number.isInteger(index) || index < 0) {
      throw new Error("Locator nth(index) requires a non-negative integer");
    }

    return new ActionableLocator(this.snapshotProvider, this.query, { kind: "nth", index }, this.innerRun());
  }

  private innerRun(): AgentRun {
    return this.run as AgentRun;
  }
}

function resolveAdapter(agent: string): AgentAdapter {
  if (agent === "researcher" || agent === "mock-researcher") return new MockResearcherAdapter();
  if (agent === "ollama") return new OllamaAdapter();
  if (agent === "reflective-self-correction") return new ReflectiveSelfCorrectionAdapter();
  throw new Error(`Unknown test agent: ${agent}`);
}

export function getByRole(snapshotProvider: AgentDOMSnapshotProvider, role: AgentRole, options: { name?: string | RegExp } = {}): BehaviorLocator {
  return baseGetByRole(snapshotProvider, role, options);
}

export function getByArtifact(snapshotProvider: AgentDOMSnapshotProvider, nameOrPath: string | RegExp, run?: unknown): BehaviorLocator {
  return baseGetByArtifact(snapshotProvider, nameOrPath, run);
}

export function getByValidation(snapshotProvider: AgentDOMSnapshotProvider, kindOrName: string | RegExp, run?: unknown): BehaviorLocator {
  return baseGetByValidation(snapshotProvider, kindOrName, run);
}

export function getByEvidence(snapshotProvider: AgentDOMSnapshotProvider, titleOrKind: string | RegExp, run?: unknown): BehaviorLocator {
  return baseGetByEvidence(snapshotProvider, titleOrKind, run);
}

export function getByFeedback(snapshotProvider: AgentDOMSnapshotProvider, textOrCategory: string | RegExp, run?: unknown): BehaviorLocator {
  return baseGetByFeedback(snapshotProvider, textOrCategory, run);
}

export function getByIntent(snapshotProvider: AgentDOMSnapshotProvider, text: string | RegExp, run?: unknown): BehaviorLocator {
  return baseGetByIntent(snapshotProvider, text, run);
}

export function getByConstraint(snapshotProvider: AgentDOMSnapshotProvider, text: string | RegExp, run?: unknown): BehaviorLocator {
  return baseGetByConstraint(snapshotProvider, text, run);
}

export function getBySuccessCriteria(snapshotProvider: AgentDOMSnapshotProvider, text: string | RegExp, run?: unknown): BehaviorLocator {
  return baseGetBySuccessCriteria(snapshotProvider, text, run);
}

export function getByPlan(snapshotProvider: AgentDOMSnapshotProvider, text: string | RegExp, run?: unknown): BehaviorLocator {
  return baseGetByPlan(snapshotProvider, text, run);
}

export function getByTrajectory(snapshotProvider: AgentDOMSnapshotProvider, name: string | RegExp = /.*/, run?: unknown): BehaviorLocator {
  return baseGetByTrajectory(snapshotProvider, name, run);
}

export function getByTrajectoryFinding(snapshotProvider: AgentDOMSnapshotProvider, kind: string | RegExp, run?: unknown): BehaviorLocator {
  return baseGetByTrajectoryFinding(snapshotProvider, kind, run);
}

export function getByContract(snapshotProvider: AgentDOMSnapshotProvider, name: string | RegExp = /.*/, run?: unknown): BehaviorLocator {
  return baseGetByContract(snapshotProvider, name, run);
}

export function getByCheckpoint(snapshotProvider: AgentDOMSnapshotProvider, name: string | RegExp, run?: unknown): BehaviorLocator {
  return baseGetByCheckpoint(snapshotProvider, name, run);
}

export function getByGate(snapshotProvider: AgentDOMSnapshotProvider, name: string | RegExp, run?: unknown): BehaviorLocator {
  return baseGetByGate(snapshotProvider, name, run);
}

export function getByContractViolation(snapshotProvider: AgentDOMSnapshotProvider, name: string | RegExp, run?: unknown): BehaviorLocator {
  return baseGetByContractViolation(snapshotProvider, name, run);
}

export function getByReflection(snapshotProvider: AgentDOMSnapshotProvider, name: string | RegExp = /.*/, run?: unknown): BehaviorLocator {
  return baseGetByReflection(snapshotProvider, name, run);
}

export function getByCorrection(snapshotProvider: AgentDOMSnapshotProvider, name: string | RegExp = /.*/, run?: unknown): BehaviorLocator {
  return baseGetByCorrection(snapshotProvider, name, run);
}

export type { BehaviorNode };

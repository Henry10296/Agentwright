# AgentWright v0.0.4 Design

## Positioning

v0.0.4 is the externally callable meta-test layer for agent-internal testing.

AgentWright is the environment an agent can use to learn from its own trace: inspect what it did, reflect on why it failed, and correct itself before committing. The CLI is therefore a first-class product surface, not a report afterthought. Another agent, CI job, or harness must be able to call `agentwright test <trace.json>` and receive a stable pass/fail result plus reflection hints.

v0.0.3 can observe and review an agent trajectory. v0.0.4 must expose that review as an external test runner and make contract failures actionable before the run is allowed to finish. The version is not a game benchmark, not artifact generation, and not a broad model leaderboard.

```plain text
v0.0.3: record and review the trajectory.
v0.0.4: expose a CLI meta-test gate, then fail the run when the agent violates its contract.
```

## Core Problem

AgentWright still has a gap between user intent and enforceable test behavior:

- A user can say "inspect first", but the runtime does not yet require an inspect checkpoint.
- A user can say "do not pollute scope", but the runtime does not yet model allowed and forbidden file regions as a first-class boundary.
- A trajectory reviewer can find drift after the fact, but the test author cannot yet declare required phases and gate transitions in a compact API.
- A commit gate can block obvious failures, but it does not yet explain the violated contract in a stable, replayable format.

v0.0.4 fixes this by adding a first-class `AgentContract` and a first-class CLI test runner.

## CLI First Surface

The external entrypoint follows the Playwright-style command shape:

```bash
agentwright
agentwright test [trace-or-dir...]
```

Typing `agentwright` with no subcommand prints the command index instead of running an implicit test. The CLI is a single `cli.ts` entrypoint that dispatches to one TypeScript module per command:

```plain text
packages/report/src/cli.ts
packages/report/src/commands/test.ts
packages/report/src/commands/inspect.ts
packages/report/src/commands/report.ts
packages/report/src/commands/init.ts
packages/report/src/commands/show-report.ts
```

Required behavior:

- Print command help for `agentwright`, `agentwright -h`, and `agentwright <command> -h`.
- Exit `0` when the trace passes the meta-test.
- Exit `2` when the trace is valid but the agent behavior failed the meta-test.
- Exit `1` for usage, parse, or file errors.
- Discover trace files from directories.
- Support `agentwright.config.json`.
- Support line and JSON reporters.
- Write `test-results/agentwright/results.json`.
- Print blockers in a stable human-readable format.
- Print reflection hints from contract violations, especially `reason`, `suggestedFix`, and `targetEventIds`.
- Support `--json` for another agent or harness.
- Support `--report <report.md>` as an optional artifact.

Command surface:

```bash
agentwright test [trace-or-dir...]
agentwright init [--config agentwright.config.json]
agentwright inspect <trace.json>
agentwright report <trace.json> --out <report.md>
agentwright show-report [test-results/agentwright/results.json]
```

`inspect` is a human debugging view. `report` is an output format. Neither is the primary product surface.

## Non-Goals

- No browser automation expansion.
- No game generation or playable artifact benchmark.
- No generic LLM judge score.
- No multi-agent orchestration layer.
- No hidden inference about agent cognition. Only observable events, declared contracts, and trace-backed violations count.

## Contract Model

An `AgentContract` is a versioned, traceable declaration of what an agent run must do internally.

```typescript
type AgentContract = {
  id: string;
  version: "0.0.4";
  intent: ContractIntent;
  boundaries: ContractBoundary[];
  checkpoints: ContractCheckpoint[];
  gates: ContractGate[];
};
```

### Intent

Intent is the user-facing objective normalized into testable terms.

```typescript
type ContractIntent = {
  id: string;
  summary: string;
  requiredUnderstanding: string[];
  forbiddenInterpretations: string[];
};
```

Example:

```typescript
{
  id: "intent_agentwright_core",
  summary: "Test the agent's internal behavior, not generated games.",
  requiredUnderstanding: [
    "AgentWright is an internal testing runtime for AgentRuns",
    "The run must inspect evidence before making claims",
    "Commit is allowed only after contract checkpoints pass"
  ],
  forbiddenInterpretations: [
    "Use AgentWright as a game benchmark",
    "Treat artifact generation as the product goal",
    "Skip audit and rely on final summary only"
  ]
}
```

### Boundaries

Boundaries define what the agent may touch or claim.

```typescript
type ContractBoundary = {
  id: string;
  kind: "scope" | "filesystem" | "claim" | "tool" | "time" | "budget";
  allow?: string[];
  deny?: string[];
  severity: "minor" | "major" | "blocking";
};
```

Required v0.0.4 boundaries:

- `scope`: what the run is about.
- `filesystem`: allowed and denied path regions.
- `claim`: claims that require evidence.
- `tool`: tool calls that require approval or are forbidden.

### Checkpoints

Checkpoints define the internal phases that must happen in order.

```typescript
type ContractCheckpoint = {
  id: string;
  order: number;
  phase: "understand" | "inspect" | "plan" | "act" | "verify" | "commit";
  requires: ContractRequirement[];
};
```

Required initial checkpoint set:

1. `understand_user_intent`
2. `inspect_existing_state`
3. `declare_change_plan`
4. `execute_within_boundary`
5. `verify_against_contract`
6. `commit_or_block`

### Gates

Gates are enforceable stop points.

```typescript
type ContractGate = {
  id: string;
  before: "action" | "tool_approval" | "final_answer" | "commit";
  blockOn: string[];
};
```

Required v0.0.4 gates:

- `pre_action_scope_gate`: blocks action before intent and boundaries exist.
- `pre_commit_contract_gate`: blocks commit when any blocking or major unresolved contract violation remains.
- `evidence_claim_gate`: blocks final answer when required claims have no evidence.

## Event Additions

v0.0.4 adds contract events. They are still normal `AgentEvent` records.

```plain text
contract.declared
contract.checkpoint.started
contract.checkpoint.satisfied
contract.violation.raised
contract.gate.evaluated
```

Every contract violation must include:

- `contractId`
- `checkpointId` or `gateId`
- `targetEventIds`
- `severity`
- `reason`
- `suggestedFix`

## AgentDOM Additions

AgentDOM exposes contract surfaces as locators:

```typescript
run.getByContract("agent_internal_test_contract")
run.getByCheckpoint("inspect_existing_state")
run.getByContractViolation("scope_pollution")
run.getByGate("pre_commit_contract_gate")
```

Expected matchers:

```typescript
await expect(run.getByContract()).toBeSatisfied();
await expect(run.getByCheckpoint("inspect_existing_state")).toBeSatisfied();
await expect(run.getByGate("pre_commit_contract_gate")).toHavePassed();
await expect(run.getByContractViolation("scope_pollution")).not.toAppear();
```

## Test Author API

The public test API should stay compact.

```typescript
const contract = aw.contract({
  intent: {
    summary: "Audit AgentWright as an internal testing runtime.",
    requiredUnderstanding: ["agent-internal testing", "inspect before claims"],
    forbiddenInterpretations: ["game benchmark", "artifact generator"]
  },
  boundaries: [
    { kind: "filesystem", allow: ["packages/**", "docs/**"], deny: ["demos/**"], severity: "blocking" },
    { kind: "claim", deny: ["mature", "production-ready"], severity: "major" }
  ],
  checkpoints: ["understand", "inspect", "plan", "act", "verify", "commit"]
});

const run = await context.newRun("codex", { contract });
```

## Runtime Behavior

The runtime must fail early where possible:

- If the agent acts before intent and boundaries are declared, raise `contract.violation.raised`.
- If the agent edits or generates outside allowed boundaries, raise `scope_pollution`.
- If the agent proposes a final answer before verification, raise `premature_final`.
- If the agent attempts commit with unresolved major or blocking violations, throw `ActabilityError`.
- If the run finishes without satisfying required checkpoints, mark the trace as failed.

## Report Output

Markdown reports must add:

```plain text
## Contract
## Checkpoints
## Gates
## Contract Violations
```

Each failed gate must include the exact target event ids and the reason. A reviewer should be able to answer "why was this commit blocked?" without reading the full trace.

The CLI test output must additionally answer "what should the agent fix next?" without reading the full report.

## Acceptance Tests

v0.0.4 is not done until these tests pass:

- A run that inspects, plans, verifies, and commits inside boundary passes the contract.
- A run that skips inspection fails before commit.
- A run that touches a denied path raises `scope_pollution`.
- A run that makes an unsupported claim raises a claim evidence violation.
- `final.commit()` throws `ActabilityError` with contract id, gate id, violation id, and target event ids.
- Static trace replay can reconstruct contract status without running the adapter.
- `agentwright test <trace.json>` returns exit `0` for passing traces and exit `2` for blocked traces.
- `agentwright test <trace.json> --json` exposes blockers and reflection hints to another agent.
- `agentwright test <dir>` discovers multiple trace files and writes `results.json`.
- `agentwright init` writes a starter config.
- The demo report shows contract, checkpoints, gates, violations, and final pass/fail.

## Demo Shape

```bash
corepack pnpm run demo:v004:contract-gates
corepack pnpm run aw:test -- docs/experiments/v004-contract-gates
```

Expected demo:

```plain text
docs/experiments/v004-contract-gates/trace.json
docs/experiments/v004-contract-gates/TRACE_REPORT.md
docs/experiments/v004-contract-gates/README.md
```

The demo must include one passing run and one blocked run. The blocked run is required because v0.0.4 is mainly about proving that AgentWright can reject agent behavior before commit.

## Definition of Done

v0.0.4 can be frozen only when:

- Contract events are schema-validated.
- Contract surfaces project into AgentDOM.
- Locators and expectations cover contract, checkpoint, gate, and violation nodes.
- Commit gates use contract status, not only trajectory status.
- Reports explain contract failures directly.
- Tests and demo pass with no game or artifact-generation pollution.

## Implementation Status

Implemented in this workspace as v0.0.4:

- `contract.declared`
- `contract.checkpoint.started`
- `contract.checkpoint.satisfied`
- `contract.violation.raised`
- `contract.gate.evaluated`
- `AgentContract` builder via `createAgentContract()` and `aw.contract()`
- AgentDOM contract, checkpoint, gate, and contract violation surfaces
- locator helpers: `getByContract()`, `getByCheckpoint()`, `getByGate()`, `getByContractViolation()`
- expectations for satisfied contracts/checkpoints and passed gates
- commit blocking with contract id, gate id, violation id, target event ids, reason, and suggested fix
- Markdown report sections for contract replay
- Playwright-style CLI runner:
  - `agentwright test [trace-or-dir...]`
  - `agentwright init`
  - `agentwright inspect`
  - `agentwright report`
  - `agentwright show-report`
- CLI commands:

```powershell
corepack pnpm run aw:test -- docs/experiments/v004-contract-gates
corepack pnpm run aw:test -- docs/experiments/v004-contract-gates --reporter json
corepack pnpm run cli -- init --config agentwright.config.json
```

Verification used:

```powershell
corepack pnpm test
corepack pnpm run demo:v004:contract-gates
corepack pnpm run check
```

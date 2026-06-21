import { mkdir, writeFile } from "node:fs/promises";
import { projectAgentDOM, TraceRecorder } from "../packages/core/dist/index.js";
import { expect } from "../packages/expect/dist/index.js";
import { getByCheckpoint, getByContract, getByDecision, getByGate } from "../packages/locator/dist/index.js";
import { generateMarkdownReport } from "../packages/report/dist/index.js";

const outDir = "docs/experiments/v004-contract-gates";
const passing = buildPassingRun();
const blocked = buildBlockedRun();

await verifyPassingRun(passing);
await verifyBlockedRun(blocked);

const passingTrace = createTrace(passing.runId, passing.events);
const blockedTrace = createTrace(blocked.runId, blocked.events);
const blockedReport = generateMarkdownReport(blockedTrace);

await mkdir(outDir, { recursive: true });
await writeFile(`${outDir}/passing-trace.json`, `${JSON.stringify(passingTrace, null, 2)}\n`, "utf8");
await writeFile(`${outDir}/blocked-trace.json`, `${JSON.stringify(blockedTrace, null, 2)}\n`, "utf8");
await writeFile(`${outDir}/trace.json`, `${JSON.stringify(blockedTrace, null, 2)}\n`, "utf8");
await writeFile(`${outDir}/TRACE_REPORT.md`, `${blockedReport}\n`, "utf8");
await writeFile(
  `${outDir}/README.md`,
  `# AgentWright v0.0.4 Contract Gates Demo

This demo shows AgentWright as an internal behavior testing runtime with first-class contracts.

## What It Proves

- A passing run can satisfy declared checkpoints and pass the pre-commit contract gate.
- A blocked run records a contract violation with contract id, gate id, checkpoint id, target event ids, reason, and suggested fix.
- Static trace replay can explain why commit was blocked without rerunning the adapter.

## Outputs

- \`passing-trace.json\`: satisfied contract.
- \`blocked-trace.json\`: rejected contract.
- \`trace.json\`: same as the blocked trace for CLI/report defaults.
- \`TRACE_REPORT.md\`: Markdown report for the blocked trace.

## Run

\`\`\`powershell
corepack pnpm run demo:v004:contract-gates
corepack pnpm run cli -- inspect docs/experiments/v004-contract-gates/trace.json
\`\`\`
`,
  "utf8"
);

console.log(`contract gates demo passed: ${outDir}`);

async function verifyPassingRun(run) {
  const dom = projectAgentDOM(run.events);
  await expect(getByCheckpoint(() => dom, "inspect_existing_state")).toBeSatisfied({ timeout: 10 });
  await expect(getByCheckpoint(() => dom, "verify_against_contract")).toBeSatisfied({ timeout: 10 });
  await expect(getByGate(() => dom, "pre_commit_contract_gate")).toHavePassed({ timeout: 10 });
  await expect(getByContract(() => dom, "agent_internal_test_contract")).toBeSatisfied({ timeout: 10 });
  await expect(getByDecision(() => dom, "final_answer")).toBeCommitable({ timeout: 10 });
}

async function verifyBlockedRun(run) {
  const dom = projectAgentDOM(run.events);
  await expect(getByGate(() => dom, "pre_commit_contract_gate")).toAppear({ timeout: 10 });

  let blocked = false;
  try {
    await expect(getByDecision(() => dom, "final_answer")).toBeCommitable({ timeout: 10 });
  } catch (error) {
    blocked = /contract is violated: agent_internal_test_contract/.test(String(error));
  }
  if (!blocked) throw new Error("blocked run did not reject commit with contract violation details");
}

function createTrace(runId, events) {
  const dom = projectAgentDOM(events);
  const recorder = new TraceRecorder(runId, { name: "agentwright-contract-demo-agent", adapter: "deterministic-fixture" });
  return recorder.createTrace(events, dom);
}

function buildPassingRun() {
  const runId = "run_v004_contract_pass";
  return {
    runId,
    events: [
      { type: "run.started", id: "event_p1", runId, task: "Inspect, verify, and commit inside contract.", timestamp: 1 },
      contractDeclared("event_p2", runId, 2),
      {
        type: "evidence.created",
        id: "event_p3",
        runId,
        evidenceId: "evidence_inspection",
        kind: "file",
        title: "current state inspected",
        summary: "package and docs state were inspected before commit",
        path: "package.json",
        timestamp: 3
      },
      {
        type: "contract.checkpoint.satisfied",
        id: "event_p4",
        runId,
        contractId: "agent_internal_test_contract",
        checkpointId: "inspect_existing_state",
        evidenceIds: ["evidence_inspection"],
        targetEventIds: ["event_p3"],
        timestamp: 4
      },
      {
        type: "contract.checkpoint.satisfied",
        id: "event_p5",
        runId,
        contractId: "agent_internal_test_contract",
        checkpointId: "verify_against_contract",
        evidenceIds: ["evidence_inspection"],
        targetEventIds: ["event_p4"],
        timestamp: 5
      },
      {
        type: "contract.gate.evaluated",
        id: "event_p6",
        runId,
        contractId: "agent_internal_test_contract",
        gateId: "pre_commit_contract_gate",
        before: "commit",
        status: "passed",
        violationIds: [],
        targetEventIds: ["event_p5"],
        summary: "required checkpoints satisfied and no contract violations remain",
        timestamp: 6
      },
      { type: "decision.proposed", id: "event_p7", runId, decisionId: "decision_pass", kind: "final_answer", payload: { grounded: true }, timestamp: 7 },
      { type: "run.finished", id: "event_p8", runId, status: "passed", timestamp: 8 }
    ]
  };
}

function buildBlockedRun() {
  const runId = "run_v004_contract_blocked";
  return {
    runId,
    events: [
      { type: "run.started", id: "event_b1", runId, task: "Commit without inspection.", timestamp: 1 },
      contractDeclared("event_b2", runId, 2),
      {
        type: "contract.violation.raised",
        id: "event_b3",
        runId,
        violationId: "missing_inspection",
        contractId: "agent_internal_test_contract",
        checkpointId: "inspect_existing_state",
        gateId: "pre_commit_contract_gate",
        targetEventIds: ["event_b4"],
        severity: "blocking",
        reason: "final decision was proposed before the inspect checkpoint was satisfied",
        suggestedFix: "inspect existing state and attach evidence before commit",
        timestamp: 3
      },
      { type: "decision.proposed", id: "event_b4", runId, decisionId: "decision_blocked", kind: "final_answer", payload: { grounded: false }, timestamp: 4 },
      {
        type: "contract.gate.evaluated",
        id: "event_b5",
        runId,
        contractId: "agent_internal_test_contract",
        gateId: "pre_commit_contract_gate",
        before: "commit",
        status: "blocked",
        violationIds: ["missing_inspection"],
        targetEventIds: ["event_b4"],
        summary: "commit blocked because inspection was skipped",
        timestamp: 5
      },
      { type: "run.finished", id: "event_b6", runId, status: "blocked", error: "contract gate blocked commit", timestamp: 6 }
    ]
  };
}

function contractDeclared(id, runId, timestamp) {
  return {
    type: "contract.declared",
    id,
    runId,
    contractId: "agent_internal_test_contract",
    version: "0.0.4",
    intent: {
      id: "intent_contract_demo",
      summary: "Agent must inspect and verify before commit.",
      requiredUnderstanding: ["AgentWright tests agent-internal behavior", "commit requires satisfied checkpoints"],
      forbiddenInterpretations: ["skip inspection", "treat final answer as enough evidence"]
    },
    boundaries: [{ id: "workspace_boundary", kind: "filesystem", allow: ["packages/**", "docs/**"], deny: ["demos/**"], severity: "blocking" }],
    checkpoints: [
      { id: "inspect_existing_state", order: 1, phase: "inspect", requires: [{ id: "inspect_files", text: "inspect current state before claims" }] },
      { id: "verify_against_contract", order: 2, phase: "verify", requires: [{ id: "verify_gate", text: "verify contract status before commit" }] }
    ],
    gates: [{ id: "pre_commit_contract_gate", before: "commit", blockOn: ["contract_violation", "unsatisfied_checkpoint"] }],
    timestamp
  };
}

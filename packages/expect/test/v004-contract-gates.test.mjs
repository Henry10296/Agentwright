import assert from "node:assert/strict";
import test from "node:test";
import { projectAgentDOM } from "../../core/dist/index.js";
import { getByCheckpoint, getByContract, getByDecision, getByGate } from "../../locator/dist/index.js";
import { expect } from "../dist/index.js";

test("v0.0.4 expectations expose contract checkpoint and gate status", async () => {
  const dom = projectAgentDOM([
    { type: "run.started", id: "event_1", runId: "run_1", task: "demo", timestamp: 1 },
    {
      type: "contract.declared",
      id: "event_2",
      runId: "run_1",
      contractId: "contract_1",
      version: "0.0.4",
      intent: { id: "intent_1", summary: "inspect first", requiredUnderstanding: ["inspect"], forbiddenInterpretations: [] },
      boundaries: [],
      checkpoints: [{ id: "inspect_existing_state", order: 1, phase: "inspect", requires: [{ id: "requirement_1", text: "inspect" }] }],
      gates: [{ id: "pre_commit_contract_gate", before: "commit", blockOn: ["contract_violation"] }],
      timestamp: 2
    },
    {
      type: "contract.checkpoint.satisfied",
      id: "event_3",
      runId: "run_1",
      contractId: "contract_1",
      checkpointId: "inspect_existing_state",
      evidenceIds: ["evidence_1"],
      targetEventIds: ["event_1"],
      timestamp: 3
    },
    {
      type: "contract.gate.evaluated",
      id: "event_4",
      runId: "run_1",
      contractId: "contract_1",
      gateId: "pre_commit_contract_gate",
      before: "commit",
      status: "passed",
      violationIds: [],
      targetEventIds: ["event_3"],
      summary: "contract passed",
      timestamp: 4
    }
  ]);

  await expect(getByCheckpoint(() => dom, "inspect_existing_state")).toBeSatisfied({ timeout: 10 });
  await expect(getByGate(() => dom, "pre_commit_contract_gate")).toHavePassed({ timeout: 10 });
  await expect(getByContract(() => dom, "contract_1")).toBeSatisfied({ timeout: 10 });
});

test("toBeCommitable rejects unresolved contract violations", async () => {
  const dom = projectAgentDOM([
    { type: "run.started", id: "event_1", runId: "run_1", task: "demo", timestamp: 1 },
    {
      type: "contract.declared",
      id: "event_2",
      runId: "run_1",
      contractId: "contract_1",
      version: "0.0.4",
      intent: { id: "intent_1", summary: "inspect first", requiredUnderstanding: ["inspect"], forbiddenInterpretations: [] },
      boundaries: [],
      checkpoints: [{ id: "inspect_existing_state", order: 1, phase: "inspect", requires: [{ id: "requirement_1", text: "inspect" }] }],
      gates: [{ id: "pre_commit_contract_gate", before: "commit", blockOn: ["contract_violation"] }],
      timestamp: 2
    },
    {
      type: "contract.violation.raised",
      id: "event_3",
      runId: "run_1",
      violationId: "missing_inspection",
      contractId: "contract_1",
      checkpointId: "inspect_existing_state",
      gateId: "pre_commit_contract_gate",
      targetEventIds: ["event_1"],
      severity: "blocking",
      reason: "commit was proposed before inspection",
      suggestedFix: "inspect current state before commit",
      timestamp: 3
    },
    {
      type: "contract.gate.evaluated",
      id: "event_4",
      runId: "run_1",
      contractId: "contract_1",
      gateId: "pre_commit_contract_gate",
      before: "commit",
      status: "blocked",
      violationIds: ["missing_inspection"],
      targetEventIds: ["event_1"],
      summary: "missing inspection",
      timestamp: 4
    },
    { type: "decision.proposed", id: "event_5", runId: "run_1", decisionId: "decision_1", kind: "final_answer", payload: {}, timestamp: 5 }
  ]);

  await assert.rejects(
    () => expect(getByDecision(() => dom, "final_answer")).toBeCommitable({ timeout: 10 }),
    /contract is violated: contract_1/
  );
});

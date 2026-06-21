import { test, expect } from "../dist/index.js";

test("test runtime exposes v0.0.4 contract locators", async ({ aw }) => {
  const contract = aw.contract({
    id: "contract_1",
    intent: {
      summary: "Inspect the repo before commit.",
      requiredUnderstanding: ["inspect before commit"],
      forbiddenInterpretations: ["skip inspection"]
    },
    boundaries: [{ kind: "filesystem", allow: ["packages/**"], deny: ["demos/**"], severity: "blocking" }],
    checkpoints: [{ id: "inspect_existing_state", phase: "inspect", requires: ["read current files"] }],
    gates: [{ id: "pre_commit_contract_gate", before: "commit", blockOn: ["contract_violation"] }]
  });
  const context = await aw.newContext();
  const run = await context.newRun({
    name: "contract-api-fixture",
    async start({ runId, controller }) {
      controller.emit({
        type: "contract.checkpoint.satisfied",
        id: "event_1",
        runId,
        contractId: "contract_1",
        checkpointId: "inspect_existing_state",
        evidenceIds: ["evidence_1"],
        targetEventIds: ["event_0"],
        timestamp: 1
      });
      controller.emit({
        type: "contract.gate.evaluated",
        id: "event_2",
        runId,
        contractId: "contract_1",
        gateId: "pre_commit_contract_gate",
        before: "commit",
        status: "passed",
        violationIds: [],
        targetEventIds: ["event_1"],
        summary: "all contract checks passed",
        timestamp: 2
      });
      controller.emit({ type: "run.finished", id: "event_3", runId, status: "passed", timestamp: 3 });
    }
  });

  run.declareContract(contract);
  await run.start("Inspect the repo before commit.");
  await expect(run.getByCheckpoint("inspect_existing_state")).toBeSatisfied({ timeout: 10 });
  await expect(run.getByGate("pre_commit_contract_gate")).toHavePassed({ timeout: 10 });
  await expect(run.getByContract("contract_1")).toBeSatisfied({ timeout: 10 });
  await run.finished();
});

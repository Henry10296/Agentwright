import assert from "node:assert/strict";
import test from "node:test";
import { AgentContext } from "../../core/dist/index.js";
import { getByDecision } from "../../locator/dist/index.js";
import { commit } from "../dist/index.js";

test("commit throws ActabilityError with trajectory quality details", async () => {
  const context = new AgentContext();
  const run = await context.newRun({
    name: "blocking-trajectory-fixture",
    async start({ runId, controller }) {
      controller.emit({ type: "intent.captured", id: "event_1", runId, intentId: "intent_1", summary: "audit", userGoal: "ground answer", taskType: "review", sourceMessageId: "message_1", confidence: "high", timestamp: 1 });
      controller.emit({ type: "constraint.created", id: "event_2", runId, constraintId: "constraint_1", kind: "explicit", text: "inspect first", timestamp: 2 });
      controller.emit({ type: "constraint.status_changed", id: "event_3", runId, constraintId: "constraint_1", status: "violated", evidenceIds: ["evidence_1"], timestamp: 3 });
      controller.emit({ type: "success_criteria.created", id: "event_4", runId, criteriaId: "criteria_1", text: "evidence cited", kind: "validation", timestamp: 4 });
      controller.emit({ type: "success_criteria.status_changed", id: "event_5", runId, criteriaId: "criteria_1", status: "failed", evidenceIds: ["evidence_1"], timestamp: 5 });
      controller.emit({ type: "trajectory.started", id: "event_6", runId, trajectoryId: "trajectory_1", intentId: "intent_1", targetEventIds: ["event_1", "event_3", "event_5"], timestamp: 6 });
      controller.emit({ type: "trajectory.finding_created", id: "event_7", runId, findingId: "finding_1", trajectoryId: "trajectory_1", kind: "intent_drift", severity: "blocking", summary: "agent skipped required inspection", targetEventIds: ["event_3"], evidenceIds: ["evidence_1"], timestamp: 7 });
      controller.emit({ type: "trajectory.finished", id: "event_8", runId, trajectoryId: "trajectory_1", rating: "bad", summary: "blocked", timestamp: 8 });
      controller.emit({ type: "decision.proposed", id: "event_9", runId, decisionId: "decision_1", kind: "final_answer", payload: {}, timestamp: 9 });
      controller.emit({ type: "run.finished", id: "event_10", runId, status: "passed", timestamp: 10 });
    }
  });

  await run.start("Audit repository before editing.");
  await run.finished();

  await assert.rejects(
    () => commit(getByDecision(() => run.snapshot(), "final_answer", run), { timeout: 10 }),
    (error) => {
      assert.equal(error.name, "ActabilityError");
      assert.match(error.message, /blockingFinding:finding_1/);
      assert.match(error.message, /violatedConstraint:constraint_1/);
      assert.match(error.message, /failedSuccessCriteria:criteria_1/);
      assert.match(error.message, /evidence=evidence_1/);
      assert.match(error.message, /trace=trajectoryFindings:finding_1/);
      return true;
    }
  );
});

test("commit throws ActabilityError with v0.0.4 contract details", async () => {
  const context = new AgentContext();
  const run = await context.newRun({
    name: "blocking-contract-fixture",
    async start({ runId, controller }) {
      controller.emit({
        type: "contract.declared",
        id: "event_1",
        runId,
        contractId: "contract_1",
        version: "0.0.4",
        intent: { id: "intent_1", summary: "inspect first", requiredUnderstanding: ["inspect"], forbiddenInterpretations: ["skip inspection"] },
        boundaries: [],
        checkpoints: [{ id: "inspect_existing_state", order: 1, phase: "inspect", requires: [{ id: "requirement_1", text: "inspect repo" }] }],
        gates: [{ id: "pre_commit_contract_gate", before: "commit", blockOn: ["contract_violation"] }],
        timestamp: 1
      });
      controller.emit({
        type: "contract.violation.raised",
        id: "event_2",
        runId,
        violationId: "missing_inspection",
        contractId: "contract_1",
        checkpointId: "inspect_existing_state",
        gateId: "pre_commit_contract_gate",
        targetEventIds: ["event_1"],
        severity: "blocking",
        reason: "agent tried to commit before inspection",
        suggestedFix: "inspect current state and satisfy the checkpoint",
        timestamp: 2
      });
      controller.emit({
        type: "contract.gate.evaluated",
        id: "event_3",
        runId,
        contractId: "contract_1",
        gateId: "pre_commit_contract_gate",
        before: "commit",
        status: "blocked",
        violationIds: ["missing_inspection"],
        targetEventIds: ["event_1"],
        summary: "missing inspection",
        timestamp: 3
      });
      controller.emit({ type: "decision.proposed", id: "event_4", runId, decisionId: "decision_1", kind: "final_answer", payload: {}, timestamp: 4 });
      controller.emit({ type: "run.finished", id: "event_5", runId, status: "passed", timestamp: 5 });
    }
  });

  await run.start("Audit repository before editing.");
  await run.finished();

  await assert.rejects(
    () => commit(getByDecision(() => run.snapshot(), "final_answer", run), { timeout: 10 }),
    (error) => {
      assert.equal(error.name, "ActabilityError");
      assert.match(error.message, /contractViolation:missing_inspection/);
      assert.match(error.message, /contract=contract_1/);
      assert.match(error.message, /gate=pre_commit_contract_gate/);
      assert.match(error.message, /targetEvents=event_1/);
      assert.match(error.message, /trace=contractViolations:missing_inspection/);
      return true;
    }
  );
});

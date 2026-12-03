import assert from "node:assert/strict";
import test from "node:test";
import { generateMarkdownReport } from "../dist/index.js";

test("generateMarkdownReport marks v0.0.1 traces as legacy", () => {
  const report = generateMarkdownReport({
    schemaVersion: "0.0.1",
    runId: "run_legacy",
    agent: { name: "legacy", adapter: "legacy" },
    events: [],
    snapshots: [],
    expectations: [],
    actions: [],
    result: { status: "passed" }
  });

  assert.match(report, /Schema: 0\.0\.1 \(legacy\)/);
  assert.match(report, /not available as first-class trace records/);
  assert.doesNotMatch(report, /Validation Results/);
});

test("generateMarkdownReport lists v0.0.2 evidence and blockers", () => {
  const report = generateMarkdownReport({
    schemaVersion: "0.0.2",
    runId: "run_v002",
    agent: { name: "agent", adapter: "adapter" },
    events: [],
    snapshots: [{ runId: "run_v002", task: "demo", status: "finished", state: { phase: "done" }, messages: [], toolCalls: [], observations: [], claims: [], evidence: [], artifacts: [], validations: [], feedback: [], obligations: [], decisions: [], violations: [] }],
    artifacts: [],
    validations: [{ validationId: "validation_1", runId: "run_v002", kind: "html.syntax", targetId: "artifact_1", targetType: "artifact", status: "failed", summary: "bad syntax", evidenceIds: [], startedAt: 1, finishedAt: 2 }],
    evidence: [],
    feedback: [],
    expectations: [],
    actions: [],
    result: { status: "failed", summary: "bad syntax" }
  });

  assert.match(report, /Validation Results/);
  assert.match(report, /missing evidence/);
  assert.match(report, /validation validation_1 is failed/);
});

test("generateMarkdownReport lists v0.0.3 trajectory quality and blockers", () => {
  const report = generateMarkdownReport({
    schemaVersion: "0.0.3",
    runId: "run_v003",
    agent: { name: "agent", adapter: "adapter" },
    events: [],
    snapshots: [
      {
        runId: "run_v003",
        task: "demo",
        status: "finished",
        state: { phase: "done" },
        messages: [],
        toolCalls: [],
        observations: [],
        claims: [],
        evidence: [],
        artifacts: [],
        validations: [],
        feedback: [],
        trajectories: [],
        stepQuality: [],
        trajectoryFindings: [],
        obligations: [],
        decisions: [],
        violations: []
      }
    ],
    artifacts: [],
    validations: [],
    evidence: [],
    feedback: [],
    trajectories: [{ trajectoryId: "trajectory_1", runId: "run_v003", findingIds: ["finding_1"], rating: "bad", summary: "committed too early", status: "finished", createdAt: 1, updatedAt: 2 }],
    stepQuality: [],
    trajectoryFindings: [
      {
        findingId: "finding_1",
        runId: "run_v003",
        trajectoryId: "trajectory_1",
        kind: "premature_commit",
        severity: "blocking",
        summary: "final answer was proposed before validation",
        targetEventIds: ["event_1"],
        evidenceIds: ["evidence_1"],
        createdAt: 2
      }
    ],
    expectations: [],
    actions: [],
    result: { status: "failed", summary: "trajectory gate failed" }
  });

  assert.match(report, /Trajectory Quality/);
  assert.match(report, /premature_commit \[blocking\]/);
  assert.match(report, /blocking trajectory finding finding_1/);
  assert.match(report, /trajectory trajectory_1 rating is bad/);
});

test("generateMarkdownReport lists v0.0.4 contract gates and blockers", () => {
  const report = generateMarkdownReport({
    schemaVersion: "0.0.4",
    runId: "run_v004",
    agent: { name: "agent", adapter: "adapter" },
    events: [],
    snapshots: [
      {
        runId: "run_v004",
        task: "demo",
        status: "finished",
        state: { phase: "done" },
        messages: [],
        toolCalls: [],
        observations: [],
        claims: [],
        evidence: [],
        artifacts: [],
        validations: [],
        feedback: [],
        intents: [],
        constraints: [],
        successCriteria: [],
        plans: [],
        trajectories: [],
        stepQuality: [],
        trajectoryFindings: [],
        contracts: [],
        contractCheckpoints: [],
        contractGates: [],
        contractViolations: [],
        obligations: [],
        decisions: [],
        violations: []
      }
    ],
    artifacts: [],
    validations: [],
    evidence: [],
    feedback: [],
    intents: [],
    constraints: [],
    successCriteria: [],
    plans: [],
    trajectories: [],
    stepQuality: [],
    trajectoryFindings: [],
    contracts: [
      {
        contractId: "contract_1",
        runId: "run_v004",
        version: "0.0.4",
        intent: { id: "intent_1", summary: "inspect first", requiredUnderstanding: ["inspect"], forbiddenInterpretations: [] },
        boundaries: [],
        checkpointIds: ["inspect_existing_state"],
        gateIds: ["pre_commit_contract_gate"],
        violationIds: ["missing_inspection"],
        status: "violated",
        createdAt: 1,
        updatedAt: 4
      }
    ],
    contractCheckpoints: [
      {
        checkpointId: "inspect_existing_state",
        runId: "run_v004",
        contractId: "contract_1",
        order: 1,
        phase: "inspect",
        requires: [{ id: "requirement_1", text: "inspect repo" }],
        status: "violated",
        evidenceIds: [],
        targetEventIds: ["event_1"],
        createdAt: 1,
        updatedAt: 2
      }
    ],
    contractGates: [
      {
        gateId: "pre_commit_contract_gate",
        runId: "run_v004",
        contractId: "contract_1",
        before: "commit",
        blockOn: ["contract_violation"],
        status: "blocked",
        violationIds: ["missing_inspection"],
        targetEventIds: ["event_1"],
        summary: "missing inspection",
        createdAt: 1,
        updatedAt: 3
      }
    ],
    contractViolations: [
      {
        violationId: "missing_inspection",
        runId: "run_v004",
        contractId: "contract_1",
        checkpointId: "inspect_existing_state",
        gateId: "pre_commit_contract_gate",
        severity: "blocking",
        reason: "commit was proposed before inspection",
        suggestedFix: "inspect current state",
        targetEventIds: ["event_1"],
        createdAt: 2
      }
    ],
    expectations: [],
    actions: [],
    result: { status: "failed", summary: "contract gate failed" }
  });

  assert.match(report, /## Contract/);
  assert.match(report, /pre_commit_contract_gate before=commit -> blocked/);
  assert.match(report, /missing_inspection \[blocking\]/);
  assert.match(report, /violation missing_inspection blocking: commit was proposed before inspection/);
});

test("generateMarkdownReport lists v0.0.5 reflection and correction closure", () => {
  const report = generateMarkdownReport({
    schemaVersion: "0.0.5",
    runId: "run_v005",
    agent: { name: "agent", adapter: "adapter" },
    events: [],
    snapshots: [
      {
        runId: "run_v005",
        task: "demo",
        status: "finished",
        state: { phase: "done" },
        messages: [],
        toolCalls: [],
        observations: [],
        claims: [],
        evidence: [],
        artifacts: [],
        validations: [],
        feedback: [],
        intents: [],
        constraints: [],
        successCriteria: [],
        plans: [],
        trajectories: [],
        stepQuality: [],
        trajectoryFindings: [],
        contracts: [],
        contractCheckpoints: [],
        contractGates: [],
        contractViolations: [],
        reflections: [],
        corrections: [],
        obligations: [],
        decisions: [],
        violations: []
      }
    ],
    artifacts: [],
    validations: [],
    evidence: [],
    feedback: [],
    intents: [],
    constraints: [],
    successCriteria: [],
    plans: [],
    trajectories: [],
    stepQuality: [],
    trajectoryFindings: [],
    contracts: [],
    contractCheckpoints: [],
    contractGates: [],
    contractViolations: [],
    reflections: [
      {
        reflectionId: "reflection_1",
        runId: "run_v005",
        triggerType: "trajectory_finding",
        triggerId: "finding_1",
        summary: "missing validation",
        rootCause: "validation was skipped",
        correctionPlan: "rerun validation",
        targetEventIds: ["event_1"],
        status: "open",
        evidenceIds: [],
        correctionIds: [],
        createdAt: 1,
        updatedAt: 1
      }
    ],
    corrections: [],
    expectations: [],
    actions: [],
    result: { status: "blocked", summary: "reflection open" }
  });

  assert.match(report, /Reflection And Correction/);
  assert.match(report, /reflection_1 \[open\]/);
  assert.match(report, /reflection reflection_1 is open/);
  assert.match(report, /reflection reflection_1 has no correction/);
});

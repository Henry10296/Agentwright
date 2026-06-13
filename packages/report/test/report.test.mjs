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

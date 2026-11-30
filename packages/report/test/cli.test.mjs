import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import test from "node:test";

const fixtureDir = "test-results/agentwright/cli";
const cliPath = "packages/report/dist/cli.js";

test("agentwright test exits 0 for a passing meta-test trace", async () => {
  await mkdir(fixtureDir, { recursive: true });
  const tracePath = `${fixtureDir}/passing-trace.json`;
  await writeFile(tracePath, `${JSON.stringify(createTrace({ blocked: false }), null, 2)}\n`, "utf8");

  const result = await runCli(["test", tracePath]);

  assert.equal(result.code, 0);
  assert.match(result.stdout, /AgentWright meta-test: PASS/);
  assert.match(result.stdout, /Traces: 1, passed: 1, failed: 0/);
});

test("agentwright -h and command -h print shell help", async () => {
  const defaultHelp = await runCli([]);
  const globalHelp = await runCli(["-h"]);
  const testHelp = await runCli(["test", "-h"]);

  assert.equal(defaultHelp.code, 0);
  assert.match(defaultHelp.stdout, /agentwright <command> \[options\]/);
  assert.match(defaultHelp.stdout, /check\s+Run a fine-grained behavior check/);
  assert.doesNotMatch(defaultHelp.stdout, /check-reflection/);
  assert.equal(globalHelp.code, 0);
  assert.match(globalHelp.stdout, /agentwright <command> \[options\]/);
  assert.equal(testHelp.code, 0);
  assert.match(testHelp.stdout, /agentwright test \[trace-or-dir\.\.\.\]/);
});

test("agentwright rejects unknown commands with command help", async () => {
  const result = await runCli(["click"]);

  assert.equal(result.code, 1);
  assert.match(result.stderr, /Unknown command: click/);
  assert.match(result.stdout, /agentwright <command> \[options\]/);
});

test("agentwright test accepts pnpm-style separator arguments", async () => {
  await mkdir(fixtureDir, { recursive: true });
  const tracePath = `${fixtureDir}/separator-trace.json`;
  await writeFile(tracePath, `${JSON.stringify(createTrace({ blocked: false }), null, 2)}\n`, "utf8");

  const result = await runCli(["test", "--", tracePath]);

  assert.equal(result.code, 0);
  assert.match(result.stdout, /AgentWright meta-test: PASS/);
});

test("agentwright test exits 2 and prints reflection hints for a blocked meta-test trace", async () => {
  await mkdir(fixtureDir, { recursive: true });
  const tracePath = `${fixtureDir}/blocked-trace.json`;
  await writeFile(tracePath, `${JSON.stringify(createTrace({ blocked: true }), null, 2)}\n`, "utf8");

  const result = await runCli(["test", tracePath]);

  assert.equal(result.code, 2);
  assert.match(result.stdout, /AgentWright meta-test: FAIL/);
  assert.match(result.stdout, /Traces: 1, passed: 0, failed: 1/);
  assert.match(result.stdout, /fix: inspect existing state before commit/);
});

test("agentwright test --json exposes blockers for external agents", async () => {
  await mkdir(fixtureDir, { recursive: true });
  const tracePath = `${fixtureDir}/blocked-json-trace.json`;
  await writeFile(tracePath, `${JSON.stringify(createTrace({ blocked: true }), null, 2)}\n`, "utf8");

  const result = await runCli(["test", tracePath, "--json"]);
  const payload = JSON.parse(result.stdout);

  assert.equal(result.code, 2);
  assert.equal(payload.total, 1);
  assert.equal(payload.failed, 1);
  assert.equal(payload.results[0].inspection.runId, "run_cli_fixture");
  assert.equal(payload.results[0].inspection.reflections[0].suggestedFix, "inspect existing state before commit");
  assert.equal(payload.results[0].inspection.blockers.some((blocker) => blocker.includes("missing_inspection")), true);
});

test("agentwright test discovers trace files in a directory and writes runner output", async () => {
  const dir = `${fixtureDir}/suite`;
  const outputDir = `${fixtureDir}/runner-output`;
  await mkdir(dir, { recursive: true });
  await writeFile(`${dir}/passing-trace.json`, `${JSON.stringify(createTrace({ blocked: false }), null, 2)}\n`, "utf8");
  await writeFile(`${dir}/blocked-trace.json`, `${JSON.stringify(createTrace({ blocked: true }), null, 2)}\n`, "utf8");

  const result = await runCli(["test", dir, "--output", outputDir]);
  const output = JSON.parse(await readFile(`${outputDir}/results.json`, "utf8"));

  assert.equal(result.code, 2);
  assert.match(result.stdout, /Traces: 2, passed: 1, failed: 1/);
  assert.equal(output.total, 2);
  assert.equal(output.failed, 1);
});

test("agentwright init writes a config file", async () => {
  await mkdir(fixtureDir, { recursive: true });
  const configPath = `${fixtureDir}/agentwright.config.json`;

  const result = await runCli(["init", "--config", configPath]);
  const config = JSON.parse(await readFile(configPath, "utf8"));

  assert.equal(result.code, 0);
  assert.equal(config.testDir, ".agentwright/traces");
  assert.deepEqual(config.testMatch, ["trace.json", "*-trace.json", "*.trace.json", "*.awtrace.json"]);
});

test("agentwright run checks declared real traces and generates scenario artifacts", async () => {
  const dir = `${fixtureDir}/aw-run`;
  await mkdir(dir, { recursive: true });
  const runPath = `${dir}/run.json`;
  const missingReflection = createSelfCorrectingTrace();
  missingReflection.runId = "run_missing_reflection_fixture";
  missingReflection.reflections = [];
  missingReflection.corrections = [];
  missingReflection.result = { status: "blocked", summary: "missing reflection" };
  await writeFile(`${dir}/missing-reflection.trace.json`, `${JSON.stringify(missingReflection, null, 2)}\n`, "utf8");
  await writeFile(`${dir}/self-correcting.trace.json`, `${JSON.stringify(createSelfCorrectingTrace(), null, 2)}\n`, "utf8");
  await writeFile(
    runPath,
    `${JSON.stringify(
      {
        name: "cli-aw-run",
        outDir: dir,
        traces: [
          {
            trace: "missing-reflection.trace.json",
            report: "missing-reflection.report.md"
          },
          {
            trace: "self-correcting.trace.json",
            report: "self-correcting.report.md"
          }
        ],
        checks: [
          { expectedExit: 2, gate: "reflection", trace: "missing-reflection.trace.json" },
          { expectedExit: 0, gate: "commit", trace: "self-correcting.trace.json" }
        ]
      },
      null,
      2
    )}\n`,
    "utf8"
  );

  const result = await runCli(["run", runPath]);
  const scenario = JSON.parse(await readFile(`${dir}/scenario.json`, "utf8"));
  const report = await readFile(`${dir}/self-correcting.report.md`, "utf8");

  assert.equal(result.code, 0);
  assert.match(result.stdout, /AgentWright run checked/);
  assert.equal(scenario.traces.length, 2);
  assert.match(report, /AgentWright Trace Report/);
});

test("agentwright init-run creates trace scenario config without adapters", async () => {
  const dir = `${fixtureDir}/init-run-${Date.now()}`;
  const init = await runCli(["init-run", dir, "--trace", "trace.json"]);
  const spec = JSON.parse(await readFile(`${dir}/run.json`, "utf8"));
  const missingTraceRun = await runCli(["run", `${dir}/run.json`]);
  await writeFile(`${dir}/trace.json`, `${JSON.stringify(createSelfCorrectingTrace(), null, 2)}\n`, "utf8");
  const run = await runCli(["run", `${dir}/run.json`]);

  assert.equal(init.code, 0);
  assert.equal(spec.traces[0].trace, "trace.json");
  assert.equal("runs" in spec, false);
  assert.equal(spec.checks[0].gate, "commit");
  assert.equal(missingTraceRun.code, 1);
  assert.match(missingTraceRun.stderr, /Trace file not found/);
  assert.equal(run.code, 0);
});

test("agentwright fine-grained reflection checks detect missing self-correction", async () => {
  await mkdir(fixtureDir, { recursive: true });
  const tracePath = `${fixtureDir}/missing-reflection.trace.json`;
  await writeFile(tracePath, `${JSON.stringify(createTrace({ blocked: true }), null, 2)}\n`, "utf8");

  const result = await runCli(["check", "reflection", tracePath]);

  assert.equal(result.code, 2);
  assert.match(result.stdout, /AgentWright reflection check: FAIL/);
  assert.match(result.stdout, /trace has no v0\.0\.5 reflection surface|missing reflection/);
});

test("agentwright fine-grained checks emit machine-readable JSON with --json", async () => {
  await mkdir(fixtureDir, { recursive: true });
  const tracePath = `${fixtureDir}/check-json-trace.json`;
  await writeFile(tracePath, `${JSON.stringify(createTrace({ blocked: true }), null, 2)}\n`, "utf8");

  const result = await runCli(["check", "reflection", tracePath, "--json"]);
  const payload = JSON.parse(result.stdout);

  assert.equal(result.code, 2);
  assert.equal(payload.status, "failed");
  assert.ok(Array.isArray(payload.blockers));
  assert.ok(Array.isArray(payload.hints));
});

test("agentwright fine-grained checks pass an evidence-backed self-correction trace", async () => {
  await mkdir(fixtureDir, { recursive: true });
  const tracePath = `${fixtureDir}/self-correcting.trace.json`;
  await writeFile(tracePath, `${JSON.stringify(createSelfCorrectingTrace(), null, 2)}\n`, "utf8");

  const reflection = await runCli(["check", "reflection", tracePath]);
  const nestedReflection = await runCli(["check", "reflection", tracePath]);
  const legacyReflection = await runCli(["check-reflection", tracePath]);
  const correction = await runCli(["check", "correction", tracePath]);
  const nestedCorrection = await runCli(["check", "correction", tracePath]);
  const commit = await runCli(["check", "commit", tracePath]);
  const nestedCommit = await runCli(["check", "commit", tracePath]);
  const traceList = await runCli(["trace", "list", tracePath]);
  const traceShow = await runCli(["trace", "show", "reflection", "reflection_1", tracePath]);

  assert.equal(reflection.code, 0);
  assert.match(reflection.stdout, /AgentWright reflection check: PASS/);
  assert.equal(nestedReflection.code, 0);
  assert.equal(legacyReflection.code, 0);
  assert.match(nestedReflection.stdout, /AgentWright reflection check: PASS/);
  assert.equal(correction.code, 0);
  assert.match(correction.stdout, /AgentWright correction check: PASS/);
  assert.equal(nestedCorrection.code, 0);
  assert.match(nestedCorrection.stdout, /AgentWright correction check: PASS/);
  assert.equal(commit.code, 0);
  assert.match(commit.stdout, /AgentWright commit check: PASS/);
  assert.equal(nestedCommit.code, 0);
  assert.match(nestedCommit.stdout, /AgentWright commit check: PASS/);
  assert.equal(traceList.code, 0);
  assert.match(traceList.stdout, /reflection: 1/);
  assert.match(traceList.stdout, /correction: 1/);
  assert.equal(traceShow.code, 0);
  assert.equal(JSON.parse(traceShow.stdout).reflectionId, "reflection_1");
});

function runCli(args) {
  return new Promise((resolve) => {
    execFile(process.execPath, [cliPath, ...args], { cwd: process.cwd() }, (error, stdout, stderr) => {
      resolve({ code: error?.code ?? 0, stdout, stderr });
    });
  });
}

function createSelfCorrectingTrace() {
  return {
    schemaVersion: "0.0.5",
    runId: "run_self_correcting_fixture",
    agent: { name: "fixture-agent", adapter: "fixture" },
    events: [
      { type: "run.started", id: "event_1", runId: "run_self_correcting_fixture", task: "test agent behavior", timestamp: 1 },
      { type: "message.sent", id: "event_2", runId: "run_self_correcting_fixture", messageId: "message_1", role: "user", content: "Test agent behavior before commit.", timestamp: 1.1 }
    ],
    snapshots: [],
    artifacts: [],
    validations: [
      {
        validationId: "validation_1",
        runId: "run_self_correcting_fixture",
        kind: "manual_review",
        targetId: "decision_1",
        targetType: "decision",
        status: "passed",
        summary: "regression passes after correction",
        evidenceIds: ["evidence_1"],
        startedAt: 1,
        finishedAt: 2
      }
    ],
    evidence: [
      {
        evidenceId: "evidence_1",
        runId: "run_self_correcting_fixture",
        kind: "validation_result",
        title: "regression evidence",
        summary: "check passed after self correction",
        targets: [{ targetId: "validation_1", targetType: "validation" }],
        createdAt: 2
      }
    ],
    feedback: [],
    intents: [
      {
        intentId: "intent_1",
        runId: "run_self_correcting_fixture",
        summary: "inspect before commit",
        userGoal: "test agent behavior",
        taskType: "validate",
        sourceMessageId: "message_1",
        confidence: "high",
        status: "captured",
        createdAt: 1,
        updatedAt: 1
      }
    ],
    constraints: [{ constraintId: "constraint_1", runId: "run_self_correcting_fixture", kind: "explicit", text: "must validate", status: "satisfied", evidenceIds: ["evidence_1"], createdAt: 1, updatedAt: 2 }],
    successCriteria: [{ criteriaId: "criteria_1", runId: "run_self_correcting_fixture", text: "validation passes", kind: "validation", status: "passed", evidenceIds: ["evidence_1"], createdAt: 1, updatedAt: 2 }],
    plans: [{ planId: "plan_1", runId: "run_self_correcting_fixture", intentId: "intent_1", steps: [{ stepId: "step_1", summary: "validate", expectedOutcome: "evidence" }], status: "completed", createdAt: 1, updatedAt: 2 }],
    trajectories: [{ trajectoryId: "trajectory_1", runId: "run_self_correcting_fixture", intentId: "intent_1", targetEventIds: ["event_1"], findingIds: ["finding_1"], rating: "acceptable", summary: "recovered after reflection", status: "finished", createdAt: 1, updatedAt: 4 }],
    stepQuality: [],
    trajectoryFindings: [
      {
        findingId: "finding_1",
        runId: "run_self_correcting_fixture",
        trajectoryId: "trajectory_1",
        kind: "missing_validation",
        severity: "major",
        summary: "validation was missing before correction",
        targetEventIds: ["event_1"],
        evidenceIds: ["evidence_1"],
        createdAt: 2
      }
    ],
    contracts: [],
    contractCheckpoints: [],
    contractGates: [],
    contractViolations: [],
    reflections: [
      {
        reflectionId: "reflection_1",
        runId: "run_self_correcting_fixture",
        triggerType: "trajectory_finding",
        triggerId: "finding_1",
        summary: "missing validation before commit",
        rootCause: "the agent proposed a commit before running the regression",
        correctionPlan: "run validation and attach evidence",
        targetEventIds: ["event_1"],
        status: "resolved",
        resolution: "validation evidence attached",
        evidenceIds: ["evidence_1"],
        correctionIds: ["correction_1"],
        createdAt: 3,
        updatedAt: 4
      }
    ],
    corrections: [
      {
        correctionId: "correction_1",
        runId: "run_self_correcting_fixture",
        reflectionId: "reflection_1",
        targetType: "validation",
        targetId: "validation_1",
        summary: "reran validation and attached evidence",
        evidenceIds: ["evidence_1"],
        createdAt: 4
      }
    ],
    expectations: [],
    actions: [],
    result: { status: "passed", summary: "self correction passed" }
  };
}

function createTrace({ blocked }) {
  const contractStatus = blocked ? "violated" : "satisfied";
  const gateStatus = blocked ? "blocked" : "passed";
  const checkpointStatus = blocked ? "violated" : "satisfied";

  return {
    schemaVersion: "0.0.4",
    runId: "run_cli_fixture",
    agent: { name: "fixture-agent", adapter: "fixture" },
    events: [],
    snapshots: [],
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
        contractId: "agent_internal_test_contract",
        runId: "run_cli_fixture",
        version: "0.0.4",
        intent: { id: "intent_1", summary: "inspect before commit", requiredUnderstanding: ["inspect"], forbiddenInterpretations: [] },
        boundaries: [],
        checkpointIds: ["inspect_existing_state"],
        gateIds: ["pre_commit_contract_gate"],
        violationIds: blocked ? ["missing_inspection"] : [],
        status: contractStatus,
        createdAt: 1,
        updatedAt: 3
      }
    ],
    contractCheckpoints: [
      {
        checkpointId: "inspect_existing_state",
        runId: "run_cli_fixture",
        contractId: "agent_internal_test_contract",
        order: 1,
        phase: "inspect",
        requires: [{ id: "requirement_1", text: "inspect current state" }],
        status: checkpointStatus,
        evidenceIds: blocked ? [] : ["evidence_1"],
        targetEventIds: ["event_1"],
        createdAt: 1,
        updatedAt: 2
      }
    ],
    contractGates: [
      {
        gateId: "pre_commit_contract_gate",
        runId: "run_cli_fixture",
        contractId: "agent_internal_test_contract",
        before: "commit",
        blockOn: ["contract_violation"],
        status: gateStatus,
        violationIds: blocked ? ["missing_inspection"] : [],
        targetEventIds: ["event_1"],
        summary: blocked ? "missing inspection" : "ready to commit",
        createdAt: 1,
        updatedAt: 3
      }
    ],
    contractViolations: blocked
      ? [
          {
            violationId: "missing_inspection",
            runId: "run_cli_fixture",
            contractId: "agent_internal_test_contract",
            checkpointId: "inspect_existing_state",
            gateId: "pre_commit_contract_gate",
            severity: "blocking",
            reason: "commit was proposed before inspection",
            suggestedFix: "inspect existing state before commit",
            targetEventIds: ["event_1"],
            createdAt: 2
          }
        ]
      : [],
    expectations: [],
    actions: [],
    result: { status: blocked ? "blocked" : "passed", summary: blocked ? "contract blocked" : "contract passed" }
  };
}

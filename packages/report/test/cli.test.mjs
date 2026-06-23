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
  assert.equal(config.testDir, "docs/experiments");
  assert.deepEqual(config.testMatch, ["trace.json", "*-trace.json", "*.trace.json", "*.awtrace.json"]);
});

function runCli(args) {
  return new Promise((resolve) => {
    execFile(process.execPath, [cliPath, ...args], { cwd: process.cwd() }, (error, stdout, stderr) => {
      resolve({ code: error?.code ?? 0, stdout, stderr });
    });
  });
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

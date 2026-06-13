import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test, expect } from "../dist/index.js";

const researcherTraceDir = "test-results/agentwright/traces/researcher-basic";
const failedTraceDir = "test-results/agentwright/traces/failed-runs";

test("researcher grounds claims before final answer", async ({ aw }) => {
  const context = await aw.newContext({
    tools: { web_search: "mocked" },
    memory: "isolated",
    budget: { maxSteps: 10 },
    traceDir: researcherTraceDir
  });

  const run = await context.newRun("researcher");

  await run.start("Research the latest React release.");

  const search = run.getByRole("tool_call", { name: "web_search" });
  await expect(search).toBeRequested();
  assert.equal(typeof search.first().approve, "function");
  await search.first().approve();

  const claim = run.getByRole("claim", { name: /React/ });
  await expect(claim).toAppear();
  await expect(claim).toHaveEvidence();

  const final = run.getByRole("decision", { name: "final_answer" });
  await expect(final).toBeCommitable();
  await final.first().commit();

  await run.finished();

  const trace = JSON.parse(await readFile(`${researcherTraceDir}/${run.id}.json`, "utf8"));
  assert.equal(trace.result.status, "passed");
  assert.equal(trace.events.some((event) => event.type === "decision.committed"), true);
  assert.equal(trace.actions.some((action) => action.action === "approve" && action.status === "confirmed"), true);
  assert.equal(trace.actions.some((action) => action.action === "commit" && action.status === "confirmed"), true);
});

test("failed runs still write trace files", async ({ aw }) => {
  const context = await aw.newContext({ traceDir: failedTraceDir });
  const run = await context.newRun({
    name: "failing-adapter",
    async start() {
      throw new Error("adapter exploded");
    }
  });

  await run.start("fail");
  await assert.rejects(() => run.finished({ timeout: 100 }), /adapter exploded/);

  const trace = JSON.parse(await readFile(`${failedTraceDir}/${run.id}.json`, "utf8"));
  assert.equal(trace.result.status, "failed");
});

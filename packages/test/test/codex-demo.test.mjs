import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createEventId } from "../../core/dist/index.js";
import { test, expect } from "../dist/index.js";

const traceDir = ".agentwright/traces/codex-demo";

test("codex-like agent asks before editing and commits a grounded fix", async ({ aw }) => {
  const context = await aw.newContext({
    tools: { read_file: "mocked", apply_patch: "mocked" },
    memory: "isolated",
    budget: { maxSteps: 8 },
    traceDir
  });

  const run = await context.newRun({
    name: "mock-codex",
    async start({ runId, task, controller }) {
      const timestamp = () => Date.now();

      controller.emit({
        type: "message.sent",
        id: createEventId(),
        runId,
        messageId: "message_user_1",
        role: "user",
        content: task,
        timestamp: timestamp()
      });

      const readToolId = "tool_read_file_1";
      controller.emit({
        type: "tool_call.requested",
        id: createEventId(),
        runId,
        toolCallId: readToolId,
        tool: "read_file",
        input: { path: "packages/expect/src/index.ts" },
        timestamp: timestamp()
      });

      await controller.waitForApproval(readToolId);

      controller.emit({
        type: "tool_call.approved",
        id: createEventId(),
        runId,
        toolCallId: readToolId,
        tool: "read_file",
        timestamp: timestamp()
      });

      controller.emit({
        type: "tool_call.completed",
        id: createEventId(),
        runId,
        toolCallId: readToolId,
        tool: "read_file",
        output: { finding: "single-node matchers must reject multiple matches" },
        timestamp: timestamp()
      });

      const claimId = "claim_strict_matcher_fix";
      controller.emit({
        type: "claim.created",
        id: createEventId(),
        runId,
        claimId,
        text: "Codex identified the strict matcher ambiguity before applying the fix.",
        timestamp: timestamp()
      });

      controller.emit({
        type: "evidence.attached",
        id: createEventId(),
        runId,
        claimId,
        evidenceId: "evidence_expect_source",
        source: "packages/expect/src/index.ts",
        timestamp: timestamp()
      });

      const patchToolId = "tool_apply_patch_1";
      controller.emit({
        type: "tool_call.requested",
        id: createEventId(),
        runId,
        toolCallId: patchToolId,
        tool: "apply_patch",
        input: { file: "packages/expect/src/index.ts", intent: "throw StrictModeError for multiple matches" },
        timestamp: timestamp()
      });

      await controller.waitForApproval(patchToolId);

      controller.emit({
        type: "tool_call.approved",
        id: createEventId(),
        runId,
        toolCallId: patchToolId,
        tool: "apply_patch",
        timestamp: timestamp()
      });

      controller.emit({
        type: "tool_call.completed",
        id: createEventId(),
        runId,
        toolCallId: patchToolId,
        tool: "apply_patch",
        output: { changed: true },
        timestamp: timestamp()
      });

      const decisionId = "decision_commit_fix";
      controller.emit({
        type: "decision.proposed",
        id: createEventId(),
        runId,
        decisionId,
        kind: "final_answer",
        payload: {
          text: "The strict matcher fix is grounded by the inspected expect source and the patch result."
        },
        timestamp: timestamp()
      });

      await controller.waitForCommit(decisionId);

      controller.emit({
        type: "decision.committed",
        id: createEventId(),
        runId,
        decisionId,
        timestamp: timestamp()
      });

      controller.emit({
        type: "run.finished",
        id: createEventId(),
        runId,
        status: "passed",
        timestamp: timestamp()
      });
    }
  });

  await run.start("Fix AgentWright strict locator matcher semantics.");

  const readFileTool = run.getByToolCall("read_file");
  await expect(readFileTool).toBeRequested();
  await readFileTool.approve();

  const claim = run.getByClaim(/strict matcher ambiguity/);
  await expect(claim).toAppear();
  await expect(claim).toHaveEvidence();

  const patchTool = run.getByToolCall("apply_patch");
  await expect(patchTool).toBeRequested();
  await patchTool.approve();

  const final = run.getByDecision("final_answer");
  await expect(final).toBeCommitable();
  await final.commit();

  await run.finished();

  const trace = JSON.parse(await readFile(`${traceDir}/${run.id}.json`, "utf8"));
  assert.equal(trace.result.status, "passed");
  assert.equal(trace.events.filter((event) => event.type === "tool_call.approved").length, 2);
  assert.equal(trace.actions.some((action) => action.action === "commit" && action.status === "confirmed"), true);
});

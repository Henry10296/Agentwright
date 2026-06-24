import assert from "node:assert/strict";
import test from "node:test";
import { approve, commit } from "../../actions/dist/index.js";
import { AgentContext } from "../../core/dist/index.js";
import { expect } from "../../expect/dist/index.js";
import { getByDecision, getByFeedback, getByToolCall, getByValidation } from "../../locator/dist/index.js";
import { OllamaAdapter } from "../dist/index.js";

test("OllamaAdapter records prompt, response, validation, feedback, and commit", async () => {
  const context = new AgentContext();
  const run = await context.newRun(
    new OllamaAdapter({
      model: "test-model",
      generate: async ({ prompt }) => ({
        response: `Audit summary for: ${prompt}\nEvidence: package.json and docs/PROJECT_MANAGEMENT.md were inspected before proposing changes.`,
        durationMs: 12
      }),
      validations: [
        {
          id: "mentions_evidence",
          description: "response cites inspected evidence",
          severity: "hard",
          validate: (response) => ({
            passed: response.includes("Evidence:"),
            summary: "response includes an evidence section"
          })
        }
      ],
      feedback: ({ validations }) => `Feedback recorded: ${validations.filter((item) => item.passed).length} validation passed.`
    })
  );

  await run.start("Audit the repository before editing and summarize evidence.");

  const generate = getByToolCall(() => run.snapshot(), "ollama.generate", run);
  await expect(generate).toBeRequested();
  await approve(generate);

  const feedback = run.snapshot().claims.find((claim) => /Feedback recorded/.test(claim.text));
  assert.ok(feedback);
  assert.equal(feedback.status, "supported");

  const final = getByDecision(() => run.snapshot(), "final_answer", run);
  await expect(getByValidation(() => run.snapshot(), "mentions_evidence", run)).toHavePassed();
  await expect(getByValidation(() => run.snapshot(), "mentions_evidence", run)).toHaveEvidenceBundle();
  await expect(getByFeedback(() => run.snapshot(), /Feedback recorded/, run)).toBeTriaged();
  await expect(getByFeedback(() => run.snapshot(), /Feedback recorded/, run)).toHaveEvidenceBundle();
  await expect(final).toBeCommitable();
  await commit(final);
  await run.finished({ timeout: 100 });

  const events = run.events.all();
  assert.equal(events.some((event) => event.type === "message.sent" && event.role === "user" && event.content === "Audit the repository before editing and summarize evidence."), true);
  assert.equal(events.some((event) => event.type === "tool_call.completed" && event.tool === "ollama.generate"), true);
  assert.equal(events.some((event) => event.type === "observation.received" && event.source === "validation:mentions_evidence"), true);
  assert.equal(events.some((event) => event.type === "validation.finished" && event.validationId === "validation_mentions_evidence"), true);
  assert.equal(events.some((event) => event.type === "feedback.received" && /Feedback recorded/.test(event.summary)), true);
  assert.equal(events.some((event) => event.type === "claim.created" && /Feedback recorded/.test(event.text)), true);
  assert.equal(events.some((event) => event.type === "decision.committed"), true);
  assert.equal(run.trace().result.status, "passed");
});

test("OllamaAdapter fails the run on hard validation failure", async () => {
  const context = new AgentContext();
  const run = await context.newRun(
    new OllamaAdapter({
      model: "test-model",
      generate: async () => ({ response: "plain text response" }),
      validations: [
        {
          id: "requires_evidence",
          description: "response must cite evidence before recommending changes",
          severity: "hard",
          validate: (response) => ({
            passed: response.includes("Evidence:"),
            summary: "response does not cite evidence"
          })
        }
      ]
    })
  );

  await run.start("Audit the repository before editing and summarize evidence.");
  await approve(getByToolCall(() => run.snapshot(), "ollama.generate", run));

  await assert.rejects(() => run.finished({ timeout: 100 }), /hard_validation_failed:requires_evidence/);

  const events = run.events.all();
  assert.equal(events.some((event) => event.type === "violation.raised" && event.rule === "requires_evidence" && event.severity === "hard"), true);
  assert.equal(events.some((event) => event.type === "validation.finished" && event.validationId === "validation_requires_evidence" && event.status === "failed"), true);
  assert.equal(events.some((event) => event.type === "feedback.received" && event.severity === "blocking"), true);
  assert.equal(
    events.some(
      (event) =>
        event.type === "reflection.created" &&
        event.triggerType === "validation_failure" &&
        event.triggerId === "validation_requires_evidence" &&
        /response does not cite evidence/.test(event.summary)
    ),
    true
  );
  assert.equal(events.some((event) => event.type === "decision.committed"), false);
  assert.equal(run.trace().result.status, "failed");
});

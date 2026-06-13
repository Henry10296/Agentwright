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
        response: `Canvas game draft for: ${prompt}`,
        durationMs: 12
      }),
      validations: [
        {
          id: "mentions_canvas",
          description: "response mentions canvas",
          severity: "hard",
          validate: (response) => ({
            passed: response.includes("Canvas"),
            summary: "response includes Canvas"
          })
        }
      ],
      feedback: ({ validations }) => `Feedback recorded: ${validations.filter((item) => item.passed).length} validation passed.`
    })
  );

  await run.start("Build a tiny graphics game.");

  const generate = getByToolCall(() => run.snapshot(), "ollama.generate", run);
  await expect(generate).toBeRequested();
  await approve(generate);

  const feedback = run.snapshot().claims.find((claim) => /Feedback recorded/.test(claim.text));
  assert.ok(feedback);
  assert.equal(feedback.status, "supported");

  const final = getByDecision(() => run.snapshot(), "final_answer", run);
  await expect(getByValidation(() => run.snapshot(), "mentions_canvas", run)).toHavePassed();
  await expect(getByValidation(() => run.snapshot(), "mentions_canvas", run)).toHaveEvidenceBundle();
  await expect(getByFeedback(() => run.snapshot(), /Feedback recorded/, run)).toBeTriaged();
  await expect(getByFeedback(() => run.snapshot(), /Feedback recorded/, run)).toHaveEvidenceBundle();
  await expect(final).toBeCommitable();
  await commit(final);
  await run.finished({ timeout: 100 });

  const events = run.events.all();
  assert.equal(events.some((event) => event.type === "message.sent" && event.role === "user" && event.content === "Build a tiny graphics game."), true);
  assert.equal(events.some((event) => event.type === "tool_call.completed" && event.tool === "ollama.generate"), true);
  assert.equal(events.some((event) => event.type === "observation.received" && event.source === "validation:mentions_canvas"), true);
  assert.equal(events.some((event) => event.type === "validation.finished" && event.validationId === "validation_mentions_canvas"), true);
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
          id: "requires_canvas",
          description: "response must mention canvas",
          severity: "hard",
          validate: (response) => ({
            passed: response.includes("canvas"),
            summary: "response does not mention canvas"
          })
        }
      ]
    })
  );

  await run.start("Build a tiny graphics game.");
  await approve(getByToolCall(() => run.snapshot(), "ollama.generate", run));

  await assert.rejects(() => run.finished({ timeout: 100 }), /hard_validation_failed:requires_canvas/);

  const events = run.events.all();
  assert.equal(events.some((event) => event.type === "violation.raised" && event.rule === "requires_canvas" && event.severity === "hard"), true);
  assert.equal(events.some((event) => event.type === "validation.finished" && event.validationId === "validation_requires_canvas" && event.status === "failed"), true);
  assert.equal(events.some((event) => event.type === "feedback.received" && event.severity === "blocking"), true);
  assert.equal(events.some((event) => event.type === "decision.committed"), false);
  assert.equal(run.trace().result.status, "failed");
});

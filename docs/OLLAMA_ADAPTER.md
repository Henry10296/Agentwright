# OllamaAdapter

`OllamaAdapter` turns a local Ollama prompt/response workflow into AgentWright events.

It is intentionally conservative: generation is a tool call that must be approved by the test side, validation is recorded as observable events, and final feedback must be committed before the run passes.

## Event Mapping

| Workflow item | AgentWright event |
| --- | --- |
| User prompt | `message.sent(role=user)` |
| Ollama generation request | `tool_call.requested(tool=ollama.generate)` |
| Test approval | `tool_call.approved(tool=ollama.generate)` emitted by adapter after command queue approval |
| Ollama response | `tool_call.completed(tool=ollama.generate)` and `message.sent(role=assistant)` |
| Response summary | `observation.received(source=ollama:{model})` |
| Validation result | `observation.received(source=validation:{id})` |
| Validation failure | `violation.raised(rule={id})` |
| Feedback | `claim.created` plus `evidence.attached` |
| Final report | `decision.proposed(kind=final_answer)` |
| Test commit | `decision.committed` emitted by adapter after command queue commit |

## Test Usage

```typescript
import { test, expect } from "@agentwright/test";

test("ollama prompt is approved, validated, and committed", async ({ aw }) => {
  const context = await aw.newContext({ traceDir: ".agentwright/traces" });
  const run = await context.newRun("ollama");

  await run.start("Write a compact validation checklist for a generated canvas game.");

  const generation = run.getByToolCall("ollama.generate");
  await expect(generation).toBeRequested();
  await generation.approve();

  const feedback = run.getByClaim(/Ollama response recorded/);
  await expect(feedback).toHaveEvidence();

  const final = run.getByDecision("final_answer");
  await expect(final).toBeCommitable();
  await final.commit();

  await run.finished();
});
```

## Programmatic Usage

Tests should inject `generate` when they need deterministic behavior:

```typescript
new OllamaAdapter({
  model: "test-model",
  generate: async ({ prompt }) => ({
    response: `Draft for: ${prompt}`,
    durationMs: 10
  }),
  validations: [
    {
      id: "non_empty",
      description: "response is not empty",
      severity: "hard",
      validate: (response) => response.trim().length > 0
    }
  ]
});
```

The default adapter calls:

```text
http://127.0.0.1:11434/api/generate
```

with:

```text
model = codellama:7b
options = { num_ctx: 1024, num_predict: 220, temperature: 0.2 }
```

## Current Blockers

- Browser visual validation is still outside this adapter.
- The adapter records validation results, but validation functions are still local code, not a standardized plugin interface.
- Hard validation failure ends the run as failed before final commit.
- This is not replay/codegen yet; it is the first native traceable Ollama workflow.

## Live Smoke Result

The default HTTP path was smoke-tested against local `codellama:7b` with reduced generation settings:

```text
options = { num_ctx: 512, num_predict: 48, temperature: 0.1 }
```

Result:

```text
status: passed
events: 13
observations:
- ollama:codellama:7b
- validation:non_empty_live_response
```

This confirms that the adapter can run a real local Ollama request and turn the prompt, response, validation, feedback, and final commit into AgentWright events.

## 15 Mini-Game Case Test

The adapter also has a deterministic 15-case mini-game test:

```text
packages/adapters/test/ollama-15-game-cases.test.mjs
```

Report:

```text
docs/experiments/ollama-adapter-15-game-cases/REPORT.md
```

This test covers fifteen game prompts and verifies that each one produces the full trace workflow:

```plain text
prompt -> ollama.generate -> validation observations -> feedback claim -> final decision commit
```

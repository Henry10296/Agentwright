# Manual Review: Ollama Game 15-Run Benchmark

## What Was Tested

Fifteen short Ollama prompts were run against `codellama:7b`.

The test intentionally avoided asking for a full game again. The previous full-file attempt timed out or produced truncated code. This run tested smaller parts of the same workflow:

- game concept
- canvas skeleton
- keyboard input
- collision
- asteroid spawning
- score/lives state
- visual polish
- bug review
- prompt strategy
- validation checklist
- AgentWright event mapping
- blocker identification
- feedback report template
- codegen scope control
- final synthesis

Raw machine-readable results:

```text
docs/experiments/ollama-game-15/results.json
```

Generated benchmark report:

```text
docs/experiments/ollama-game-15/REPORT.md
```

## Quantitative Result

- Total runs: 15
- Completed: 15
- Timeouts: 0
- Other errors: 0
- Average completed latency: 4,634ms
- Min completed latency: 1,322ms
- Max completed latency: 11,691ms
- Heuristic passes: 8 / 15

The absence of timeouts is important: local `codellama:7b` is much more usable when the task is decomposed into narrow prompts.

## Qualitative Findings

### 1. Scoped prompts work better than full-file generation

The first full-game attempt timed out. The second full-game attempt returned partial code. In contrast, all 15 scoped prompts completed.

This is the main practical lesson: local 7B models can help with game subsystems, but asking for a complete polished game in one response is not reliable.

### 2. The model is useful for scaffolding and review

The strongest outputs were:

- `03_input_controls`
- `04_collision`
- `08_bug_review_collision`
- `10_validation_checklist`
- `12_blockers`
- `13_feedback_report`

These tasks are bounded, concrete, and do not require the model to maintain a large single-file program in memory.

### 3. The model still ignores formatting constraints

Several responses used markdown fences even when prompted with "No markdown fences."

This matters for automation. A codegen pipeline needs sanitization before writing files or running generated code.

### 4. Some outputs were still truncated or incomplete

`03_input_controls` stopped mid-handler. `05_asteroid_spawning` also stopped before completing the function.

This means "completed API call" does not mean "complete usable artifact." The output must be validated for structural completeness.

### 5. Some outputs are shallow unless the prompt asks for operational detail

`06_score_lives` and `15_final_summary` returned short, low-detail answers. They were not wrong, but they were not enough to drive implementation.

Prompting should ask for concrete checks, invariants, or failure cases rather than generic summaries.

### 6. Heuristics help triage but cannot replace manual review

The benchmark's heuristic pass/fail is intentionally simple. Some review cases are false negatives, but the signal is still useful: it quickly highlights prompts that need human inspection.

For AgentWright, the right model is:

```plain text
heuristic triage -> human/agent review -> validation evidence -> feedback report
```

## Blockers

### B1: Browser visual validation is still blocked

The Codex app's Node REPL browser path failed with:

```text
windows sandbox failed: runner error: CreateProcessAsUserW failed: 5
```

Impact: no automated screenshot/canvas-pixel validation was completed in this run.

Mitigation: use a local Playwright/Chrome setup outside the blocked Node REPL path, or add a project-level visual smoke test when browser automation is available.

### B2: Full-game generation remains unreliable

Full single-file generation timed out or truncated.

Impact: AgentWright should not market this as "local model generates complete game reliably."

Mitigation: demonstrate a controlled workflow: plan, subsystem generation, approval, validation, correction, report.

### B3: Output sanitization is required

The model emitted markdown fences despite instructions.

Impact: naive file writing from model output is risky.

Mitigation: add a sanitizer or make generated output an inspected artifact before applying patches.

### B4: Completed response does not imply usable code

Some outputs were complete from the API perspective but incomplete as code.

Impact: run status alone is not enough for AgentWright traces.

Mitigation: trace validation events separately from model response events.

### B5: Current records are not yet native AgentWright traces

The 15-run benchmark produced JSON and Markdown records, but it did not emit AgentWright `AgentEvent`s.

Impact: this proves the experiment process, but not yet AgentWright's unique value.

Mitigation: build an Ollama adapter that turns each prompt/response/validation/review into traceable AgentWright events.

## Feedback For AgentWright

The experiment clarifies the product problem:

AgentWright should not merely record that an agent produced text. It should record whether that text survived approval, validation, and review.

The useful trace should answer:

- What did the model attempt?
- What was approved?
- What was rejected or corrected?
- What validation evidence exists?
- What blockers were hit?
- What experience should be reused next time?

The next strong demo should be:

```plain text
OllamaAdapter -> AgentEvent trace -> approval actions -> validation events -> feedback report
```

That would connect the current protocol work to the actual need exposed by this test.

## Recommendation

Do not expand into replay/codegen yet.

First implement a minimal Ollama experiment adapter:

1. Send a prompt to local Ollama.
2. Emit `tool_call.requested` for model generation.
3. Require test-side approval before accepting generated code or report text.
4. Emit `claim.created` for model observations.
5. Attach validation evidence.
6. Commit a final feedback report only after validation passes.

This will make AgentWright's value concrete: it turns local-model trial and error into a controlled, reviewable, evidence-backed workflow.

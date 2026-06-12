# Ollama Game Demo Report

## Purpose

This report records the practical experience of using a local Ollama model to generate a small graphics game, then turning the output into a runnable demo.

The goal was not to ship a production game. The goal was to learn how local model output behaves when asked to create a visual, interactive artifact, and to capture feedback that can guide future AgentWright demos.

## Environment

- Date: 2026-06-12
- Repository branch: `core/v0.0.1-runtime`
- Ollama version: `0.30.7`
- Local models listed:
  - `codellama:7b`
  - `deepseek-r1:latest`
  - `deepseek-r1:8b`
- Model used for the demo attempt: `codellama:7b`

## Prompt Used

The first prompt asked for a complete single-file HTML5 Canvas game:

```text
Create a single-file HTML5 Canvas mini game. Requirements:
- no external dependencies
- simple 2D graphics, not text-only
- player controls a glowing triangle spaceship with WASD/arrow keys
- collect cyan orbs, avoid red asteroids
- include score, lives, restart, and smooth animation
- output only the complete HTML code, no markdown fences
```

The request timed out before producing usable output.

The second prompt constrained the scope more tightly:

```text
Return ONLY a complete compact HTML file under 140 lines. HTML5 canvas game:
black space background, glowing triangle ship controlled by WASD/arrow keys,
collect cyan orbs, avoid red asteroids, score, lives, game over, press R restart.
No explanations, no markdown.
```

## Model Output Observed

`codellama:7b` produced a recognizable game skeleton:

- `canvas` setup
- `Ship`, `Orb`, and `Asteroid` classes
- score and lives variables
- rough animation/update loop
- partial keyboard handling

The output was not directly usable:

- The response was truncated around the keyboard switch statement.
- The ship update logic moved the player automatically rather than based on input.
- Collision checks were incorrect.
- Visual styling was minimal and did not match the requested "glowing spaceship" quality.
- Restart/game-over handling was incomplete.
- The response included markdown fences despite being instructed not to.

## Human Fixes Applied

The generated direction was kept, but the implementation was rewritten into a complete standalone demo:

- Added responsive page layout around the canvas.
- Implemented stable keyboard movement with WASD and arrow keys.
- Added a glowing triangle ship with thrust effect.
- Added cyan collectibles with pulse/glow.
- Added red asteroid spawning from screen edges.
- Added collision handling, lives, game over, restart, and best score.
- Added particles and screen shake for feedback.
- Kept the demo dependency-free and runnable as a local HTML file.

Final demo file:

```text
demos/ollama-space-orbs/index.html
```

## Validation

Validation performed:

```text
node -e "... new Function(script) ..."
```

Result:

```text
html script syntax ok: 1
```

Full repository test suite:

```text
corepack pnpm test
```

Result:

```text
26 tests passed
```

Browser automation was attempted through the Codex app's Node REPL tooling, but the local Windows sandbox failed to start the kernel:

```text
windows sandbox failed: runner error: CreateProcessAsUserW failed: 5
```

Because of that, browser screenshot validation was not completed in this run.

## Experience Notes

What worked:

- Ollama was available locally and could answer small prompts.
- `codellama:7b` understood the requested game shape.
- The model produced useful scaffolding and object names quickly once the prompt was reduced.
- Local generation was private and did not require a network model call.

What did not work well:

- Long single-file code generation was slow and timed out.
- Output truncation made the first usable attempt incomplete.
- The model did not reliably follow formatting instructions.
- Generated game logic needed engineering correction before it was playable.
- Visual polish was below the requested quality without manual design work.

## Feedback

For local Ollama coding demos, the better workflow is:

1. Ask for a short implementation plan or scaffold first.
2. Generate one subsystem at a time: input, physics, drawing, collision, UI.
3. Keep `num_ctx` and `num_predict` conservative for local 7B models.
4. Treat model output as a draft, not as final code.
5. Always run syntax checks and, for browser demos, visual/browser checks when tooling is available.
6. Record the exact prompt, model, failure mode, manual fixes, and validation result.

For AgentWright specifically, this is a useful future demo category:

```plain text
User task -> local model draft -> tool approval -> human/agent correction -> validation -> trace/report
```

That flow would demonstrate AgentWright's value better than the game itself: the trace can show what the model proposed, what needed approval, what was fixed, and what validation proved.

## Follow-Up Candidates

- Add an AgentWright trace test that models this Ollama workflow.
- Capture the original Ollama response as an artifact if future reproducibility is needed.
- Add screenshot-based validation once browser automation is available.
- Compare `codellama:7b` and `deepseek-r1:8b` on the same game prompt.
- Track latency, truncation rate, syntax pass rate, and manual-fix effort across prompts.

## Follow-Up: 15-Run Benchmark

A follow-up benchmark ran 15 scoped prompts against `codellama:7b` to test the experience more systematically.

Artifacts:

```text
docs/experiments/ollama-game-15/results.json
docs/experiments/ollama-game-15/REPORT.md
docs/experiments/ollama-game-15/MANUAL_REVIEW.md
```

Headline result:

- 15 / 15 prompts completed.
- 0 timeouts.
- Average completed latency: 4,634ms.
- Heuristic passes: 8 / 15.

Main feedback:

- Scoped subsystem prompts are much more reliable than full single-file game generation.
- Completed local-model responses still need structural validation and manual review.
- Browser visual validation remains blocked by the current Windows sandbox issue.
- The next AgentWright demo should turn Ollama prompt, response, approval, validation, and feedback into native trace events.

# OllamaAdapter 15 Mini-Game Case Test

## Purpose

This test checks whether `OllamaAdapter` can carry fifteen different mini-game generation cases through the same AgentWright event workflow:

```plain text
prompt -> response -> validation -> feedback -> final commit
```

The purpose is not to prove that a local model can fully generate fifteen production-ready games. The purpose is to prove that fifteen game-generation attempts can be represented, approved, validated, reviewed, and committed as AgentWright traces.

## Test Type

- Type: deterministic adapter-level test
- File: `packages/adapters/test/ollama-15-game-cases.test.mjs`
- Generator: injected fake Ollama generator
- Reason: full live generation is too slow and non-deterministic for the test suite
- Live path coverage: `docs/OLLAMA_ADAPTER.md` records a real local `codellama:7b` smoke test

## Fifteen Mini-Game Cases

| Case | Mini-game | Core mechanic | Controls |
| --- | --- | --- | --- |
| 1 | Orb Dodger | collect orbs, avoid asteroids | WASD or arrow keys |
| 2 | Paddle Pong | bounce ball for score | ArrowLeft and ArrowRight |
| 3 | Brick Pop | paddle, ball, destructible bricks | ArrowLeft and ArrowRight |
| 4 | Snake Dash | food, growth, wall collision | WASD or arrow keys |
| 5 | Maze Runner | reach exit without touching walls | WASD or arrow keys |
| 6 | Star Shooter | shoot falling enemies | A/D and Space |
| 7 | Coin Catcher | catch coins, avoid bombs | ArrowLeft and ArrowRight |
| 8 | Flap Gate | pass through moving gates | Space |
| 9 | Lane Racer | dodge cones, collect fuel | ArrowLeft and ArrowRight |
| 10 | Memory Tiles | repeat highlighted tile sequence | Mouse click |
| 11 | Rhythm Taps | tap notes on target line | Space |
| 12 | Lunar Dot | slow a falling dot onto a pad | Arrow keys |
| 13 | Target Clicker | click shrinking targets before timer ends | Mouse click |
| 14 | Tower Stack | drop moving blocks onto a tower | Space |
| 15 | Color Match | swap colors to match falling tokens | Arrow keys and Space |

## What Each Case Validates

Each case must produce trace evidence for:

- User prompt: `message.sent(role=user)`
- Generation request: `tool_call.requested(tool=ollama.generate)`
- Approval path: `tool_call.approved(tool=ollama.generate)`
- Response: `tool_call.completed(tool=ollama.generate)`
- Validation observations:
  - `validation:mentions_canvas`
  - `validation:mentions_case_id`
  - `validation:mentions_controls`
- Feedback: `claim.created` plus `evidence.attached`
- Final report: `decision.proposed(kind=final_answer)`
- Commit: `decision.committed`

## Experience

What worked:

- The same adapter event protocol handled fifteen distinct game prompts without special cases.
- The response, validation, and feedback all became queryable AgentDOM nodes.
- The test-side approval and commit flow stayed consistent across all cases.
- The deterministic generator makes the suite fast and reliable.

What this does not prove:

- It does not prove that live `codellama:7b` can generate fifteen complete playable games.
- It does not perform browser rendering or screenshot validation.
- It does not validate full HTML/Canvas code for each case.

## Feedback

This test is useful because it shows AgentWright can standardize the workflow around model-generated game attempts. The missing product layer is now clearer:

```plain text
generated artifact -> executable validation -> visual evidence -> feedback report
```

The next step should not be more mock cases. It should be one or two real artifact cases where the generated HTML is saved, syntax-checked, opened in a browser, and attached back to the trace as validation evidence.

## Blockers

- Browser visual validation remains blocked in the current Codex app environment.
- Live Ollama full-game generation is still too slow and too unreliable for CI.
- The adapter does not yet persist generated artifacts to files.
- Validation functions are local callbacks, not a formal plugin/check system.
- There is no report generator that turns traces into a human-readable experiment report automatically.

# Ollama Mini Games Real Playable Suite Trace Report

## Summary

- Playable demo: `demos/ollama-mini-games/index.html`
- Game manifest: `demos/ollama-mini-games/games-data.js`
- Total games: 15
- Passed traces: 15
- Failed traces: 0
- Total AgentWright events: 225
- Total actions: 60
- Total expectations: 90

## Trace Table

| Game | Kind | Status | Events | Actions | Expectations | Trace |
| --- | --- | --- | ---: | ---: | ---: | --- |
| Orb Dodger | orb | passed | 15 | 4 | 6 | `docs/experiments/ollama-mini-games-real/traces/orb-dodger.json` |
| Paddle Pong | pong | passed | 15 | 4 | 6 | `docs/experiments/ollama-mini-games-real/traces/paddle-pong.json` |
| Brick Pop | bricks | passed | 15 | 4 | 6 | `docs/experiments/ollama-mini-games-real/traces/brick-pop.json` |
| Snake Dash | snake | passed | 15 | 4 | 6 | `docs/experiments/ollama-mini-games-real/traces/snake-dash.json` |
| Maze Runner | maze | passed | 15 | 4 | 6 | `docs/experiments/ollama-mini-games-real/traces/maze-runner.json` |
| Star Shooter | shooter | passed | 15 | 4 | 6 | `docs/experiments/ollama-mini-games-real/traces/star-shooter.json` |
| Coin Catcher | catcher | passed | 15 | 4 | 6 | `docs/experiments/ollama-mini-games-real/traces/coin-catcher.json` |
| Flap Gate | flap | passed | 15 | 4 | 6 | `docs/experiments/ollama-mini-games-real/traces/flap-gate.json` |
| Lane Racer | racer | passed | 15 | 4 | 6 | `docs/experiments/ollama-mini-games-real/traces/lane-racer.json` |
| Memory Tiles | memory | passed | 15 | 4 | 6 | `docs/experiments/ollama-mini-games-real/traces/memory-tiles.json` |
| Rhythm Taps | rhythm | passed | 15 | 4 | 6 | `docs/experiments/ollama-mini-games-real/traces/rhythm-taps.json` |
| Lunar Dot | lunar | passed | 15 | 4 | 6 | `docs/experiments/ollama-mini-games-real/traces/lunar-dot.json` |
| Target Clicker | target | passed | 15 | 4 | 6 | `docs/experiments/ollama-mini-games-real/traces/target-clicker.json` |
| Tower Stack | stack | passed | 15 | 4 | 6 | `docs/experiments/ollama-mini-games-real/traces/tower-stack.json` |
| Color Match | color | passed | 15 | 4 | 6 | `docs/experiments/ollama-mini-games-real/traces/color-match.json` |

## Experience

- All fifteen games are real entries in the playable Canvas suite.
- Every game has an AgentWright trace recording prompt, generation request, approval, response, validation observations, feedback claim, and final commit.
- The traces use a deterministic generator so records are reproducible and fast.
- The playable artifact is shared: game selection happens inside `index.html`.

## Feedback

This closes the previous gap between "adapter-level cases" and "playable artifacts." The suite now has both:

- a real browser game surface for users to play
- per-game AgentWright traces for audit and feedback

## Playtest Feedback

User playtest feedback on 2026-06-12 found two issues:

- Game 5, `Maze Runner`, was not correct.
- Game 10, `Memory Tiles`, was unclear to complete.

Fix record:

```text
docs/experiments/ollama-mini-games-real/FEEDBACK_FIXES.md
```

Regression coverage added:

- `maze runner has a reachable start-to-exit maze`
- `memory tiles exposes watch, repeat, and progress feedback`

Remaining blockers:

- Browser screenshot validation is still not automated in this environment.
- The traces use deterministic generated responses, not fifteen live Ollama full-game generations.
- The next improvement should attach visual/browser validation evidence to each trace.

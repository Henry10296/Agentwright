# Ollama Mini Games

This directory contains a playable 15-game HTML5 Canvas suite.

Open:

```text
demos/ollama-mini-games/index.html
```

The games are listed in `games-data.js` and run in a shared canvas shell. Each game has separate rules, controls, scoring, and fail/restart behavior.

## Included Games

1. Orb Dodger
2. Paddle Pong
3. Brick Pop
4. Snake Dash
5. Maze Runner
6. Star Shooter
7. Coin Catcher
8. Flap Gate
9. Lane Racer
10. Memory Tiles
11. Rhythm Taps
12. Lunar Dot
13. Target Clicker
14. Tower Stack
15. Color Match

## AgentWright Records

Each game is also exercised through `OllamaAdapter` tests so the prompt, response, validation, feedback, and commit path are captured as AgentWright events.

Generated trace records are written by:

```text
scripts/run-ollama-mini-games-traces.mjs
```

Output:

```text
docs/experiments/ollama-mini-games-real/traces/
docs/experiments/ollama-mini-games-real/REPORT.md
docs/experiments/ollama-mini-games-real/results.json
```

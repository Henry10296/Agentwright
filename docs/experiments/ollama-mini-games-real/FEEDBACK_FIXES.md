# Playtest Feedback Fixes

Date: 2026-06-12

## User Feedback

- Game 5, `Maze Runner`, was not correct.
- Game 10, `Memory Tiles`, was unclear; the player did not know how to complete it.
- Overall suite was acceptable.

## Fixes

### Game 5: Maze Runner

Problem:

- The previous wall layout was visually maze-like but not clearly playable.
- The start/exit relationship was unclear.
- Collision feedback could repeatedly drain lives without a clear reset.

Fix:

- Replaced ad hoc wall rectangles with a 16 x 10 grid maze.
- Added explicit `START` and `EXIT` labels.
- Verified the maze has a reachable path from start cell `(1, 9)` to exit cell `(14, 1)`.
- Wall contact now deducts one life, resets the player to start, and uses a cooldown to prevent repeated instant damage.

Regression test:

```text
maze runner has a reachable start-to-exit maze
```

### Game 10: Memory Tiles

Problem:

- The previous version briefly highlighted one tile but did not communicate the full task.
- It was unclear when to watch and when to click.
- There was no progress feedback.

Fix:

- Added explicit `watch` and `repeat` phases.
- Added visible message text:
  - `Watch the highlighted tile.`
  - `Your turn: click N tiles.`
  - `Wrong tile. Watch again.`
  - `Correct. Watch the longer sequence.`
- Added `Progress current/target` display.
- Added tile labels `1` to `4`.
- Wrong click now deducts a life and replays the sequence instead of ending the game immediately.

Regression test:

```text
memory tiles exposes watch, repeat, and progress feedback
```

## Validation

Checks run after the fix:

```text
html ok
corepack pnpm test
```

Result:

```text
62 tests passed
```

## Experience

This is the useful part for AgentWright:

- A playable artifact alone is not enough; playtest feedback must become tracked evidence.
- User feedback should become targeted regression tests.
- For game-like artifacts, "trace passed" is weaker than "a player understood and completed the loop."
- The next quality layer should attach visual/playtest feedback directly to the trace report.

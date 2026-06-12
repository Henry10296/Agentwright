# AgentWright v0.0.1 Mini-Games Retrospective

Date: 2026-06-12
Status: DONE_WITH_CONCERNS
Frozen tag: `v0.0.1-playtest-freeze`

## What Shipped

- A playable browser demo with 15 mini-games.
- A deterministic AgentWright trace suite for all 15 games.
- An OllamaAdapter that maps prompt, response, validation, and feedback into AgentWright events.
- A 15-run local Ollama benchmark using `codellama:7b`.
- User feedback fixes for:
  - Game 5, `Maze Runner`
  - Game 10, `Memory Tiles`

## Delivery Metrics

| Metric | Result |
| --- | ---: |
| Playable games | 15 |
| Passed game traces | 15 |
| Failed game traces | 0 |
| AgentWright events in playable suite | 225 |
| AgentWright actions | 60 |
| AgentWright expectations | 90 |
| Local Ollama benchmark runs | 15 |
| Completed Ollama runs | 15 |
| Ollama heuristic passes | 8 |
| Tests at freeze | 62 passed |

## What Worked

- The core event model is useful for recording an AI-assisted build process.
- Short Ollama prompts for subsystems worked better than asking for a full game in one shot.
- AgentWright traces gave a stable audit trail for prompt, response, approval, validation, feedback, and commit.
- User feedback converted cleanly into narrow regression tests.
- The playable suite made weak spots obvious. Game 5 looked like a maze but did not read as a proper playable maze. Game 10 had mechanics but no clear player instruction loop.

## What Did Not Work

- Trace pass did not equal playtest pass.
- Static validation could not catch whether a player understood how to complete Memory Tiles.
- The first Maze Runner implementation had the shape of a maze but lacked strong start, exit, path, and failure feedback.
- Current records still separate human feedback from trace evidence. The feedback is documented, but not yet emitted as first-class AgentWright events in the playable run.
- Browser screenshot and pixel checks remain blocked, so visual evidence is weaker than it should be.

## Main Lesson

AgentWright v0.0.1 is strongest as an audit layer for AI work, not as a full quality oracle.

It can record what was asked, what was approved, what was validated, and what was fixed. It cannot yet prove that a player understands the loop unless playtest observations become events and those events drive regression tests.

## Blockers

| Blocker | Impact | Current Mitigation |
| --- | --- | --- |
| Browser automation unavailable in this environment | No screenshot or canvas-pixel evidence | Static JS checks plus human screenshots |
| Local Ollama output quality is uneven | Full game generation is unreliable | Use subsystem prompts and deterministic trace replay |
| Feedback is not first-class event data yet | Replay/codegen cannot learn from playtest problems | Keep Markdown records and regression tests |
| Trace validation is mostly structural | A game can pass trace but still confuse a player | Add playtest-specific observations and expectations |

## Decisions To Carry Forward

- Keep v0.0.1 frozen as a proof of the AgentWright event pattern plus playable feedback loop.
- Do not market replay/codegen as solved from this milestone.
- Treat local Ollama as a draft generator, not an autonomous game builder.
- Make feedback events a v0.0.2 priority.
- Add visual validation before calling future game demos complete.

## Next Engineering Slice

1. Add first-class feedback events:
   - `feedback.received`
   - `feedback.triaged`
   - `feedback.regression_added`
   - `feedback.closed`
2. Extend OllamaAdapter so prompt, response, validation, feedback, and revision are all visible in one trace.
3. Add browser visual validation when the environment supports it.
4. Add one report that joins:
   - model attempt
   - generated artifact
   - validation output
   - user feedback
   - fix commit
   - regression test

## Completion Summary

```text
STATUS: DONE_WITH_CONCERNS

Frozen:
  branch: core/v0.0.1-runtime
  commit: 4924710
  tag: v0.0.1-playtest-freeze

Strong result:
  AgentWright can record and audit AI-assisted game construction.

Concern:
  The current trace model does not yet treat user playtest feedback as first-class event data.

Next Step:
  PRIMARY: implement feedback events and wire them into OllamaAdapter traces.
  ALTERNATE: add browser screenshot/canvas validation once browser automation is available.
```

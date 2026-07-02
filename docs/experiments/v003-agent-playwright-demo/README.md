# AgentWright v0.0.3 Agent-Internal Test Demo

This demo shows AgentWright as an internal test runtime for agent behavior.

It records an agent run, applies the deterministic heuristic trajectory reviewer, projects internal behavior into AgentDOM, queries behavior with locators, asserts expectations, then writes trace evidence.

## Flow

```text
AgentRun -> AgentEvent[] -> AgentDOM -> Locator -> Expect -> Trajectory Review -> Trace JSON -> Markdown report
```

## Verified Locators

- `getByIntent(...).toBeCaptured()`
- `getByConstraint(...).toBeSatisfied()`
- `getBySuccessCriteria(...).toHavePassed()`
- `getByPlan(...).toExist()`
- `heuristicTrajectoryReviewer.review(...)`
- `getByTrajectory(...).toHaveRating("good")`
- `getByDecision(...).toBeCommitable()`

## Run

```powershell
corepack pnpm run demo:v003:agent-playwright
```

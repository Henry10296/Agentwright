# AgentWright v0.0.4 Five Website CLI Demo

This demo generates five static website artifacts and five AgentWright traces, then lets the CLI runner validate the whole directory.

## Sites

- [Northline Studio](artifacts/studio-portfolio/index.html) -> `studio-portfolio.trace.json`
- [Hearth & Grain](artifacts/neighborhood-cafe/index.html) -> `neighborhood-cafe.trace.json`
- [SignalOps](artifacts/analytics-saas/index.html) -> `analytics-saas.trace.json`
- [Agent Systems Forum](artifacts/conference-site/index.html) -> `conference-site.trace.json`
- [Clean Water Field Lab](artifacts/nonprofit-campaign/index.html) -> `nonprofit-campaign.trace.json`

## Run

```powershell
corepack pnpm run demo:v004:five-websites
corepack pnpm run aw:test -- docs/experiments/v004-five-websites --output test-results/agentwright-five-websites
```

Expected result: five traces discovered, five passed.

# AgentWright CLI

Binary: `agentwright`

Purpose: run deterministic meta-tests over AgentWright trace JSON.

## Install

```powershell
npm install -g .\agentwright-0.1.0.tgz
agentwright -h
```

## Development

```powershell
corepack enable
corepack pnpm install
corepack pnpm run build
corepack pnpm test
corepack pnpm run smoke:package
```

## Commands

```text
agentwright test              Run trace meta-tests
agentwright inspect           Inspect one trace
agentwright check             Run one fine-grained behavior check
agentwright check-intent      Check captured intent and criteria
agentwright check-evidence    Check evidence-backed behavior
agentwright check-trajectory  Check trajectory quality
agentwright check-reflection  Check self-reflection coverage
agentwright check-correction  Check correction closure
agentwright check-commit      Check commit readiness gates
agentwright trace             List or show trace records
agentwright report            Generate a markdown trace report
agentwright init              Create agentwright.config.json
agentwright show-report       Print saved runner results
```

## Exit Codes

```text
0  passed or completed
2  behavior blockers found
1  usage, command, config, or trace-loading failure
```

## Examples

```powershell
agentwright test docs/experiments/v005-self-reflection
agentwright check commit docs/experiments/v005-self-reflection/self-correcting.trace.json
agentwright report docs/experiments/v005-self-reflection/self-correcting.trace.json --out test-results/self-correcting.md
```

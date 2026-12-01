# AgentWright vs. neighboring tools

AgentWright is a **deterministic gate for agent behavior**. The tools it gets compared to fall into three neighboring categories, and each is the right tool for a different job. This page states the category differences honestly — no cross-vendor scorecard, no numbers produced by running other people's tools on criteria they were never designed for.

Fairness statement: category positions below are summarized from the vendors' own public documentation (as of 2026-12). Each tool evolves; check their docs for current capabilities.

## Category comparison

| | Inspects | Who decides pass/fail | Same trace → same verdict | CI-native gate | Declared limits |
|---|---|---|---|---|---|
| **AgentWright** | The agent's **process between calls**: declared intent, evidence chains, trajectory order, reflection/correction loops, commit readiness | Deterministic rule engine over the trace — a model never decides | Yes — core contract | Yes — exit code `0` / `2`, pre-commit hook, GitHub Action | Yes — the checking floor is stated as a formal bound and shipped in a manifest |
| **LLM observability** — [LangSmith](https://langchain.com/langsmith), [Langfuse](https://langfuse.com), [AgentOps](https://agentops.ai) | Everything, for **inspection**: traces, spans, dashboards, optional evals | Humans reviewing dashboards; optional eval scoring on top | Evals that use model grading vary run-to-run | Reporting platform, not a gate — it shows you what happened, it does not decide whether that is acceptable | n/a (inspection is their job) |
| **LLM eval frameworks** — [OpenAI Evals](https://github.com/openai/evals), [deepeval](https://github.com/confident-ai/deepeval), [promptfoo](https://promptfoo.dev) | **Model outputs** against expectations (prompts, tasks, model versions) | Mixed: exact/string assertions are deterministic; open-ended criteria use LLM-as-judge scoring | Deterministic for exact-match assertions; judge-graded scores can vary | Test-runner style pass/fail on assertions | Varies by framework |
| **Guardrails** — [Guardrails AI](https://github.com/guardrails-ai/guardrails), [NeMo Guardrails](https://github.com/NVIDIA/NeMo-Guardrails) | **Inputs and outputs** around a single model call | Deterministic validators (schema, format, rules) plus some LLM checks | Validators are deterministic | Focused on I/O validation, not CI gating of agent process | Varies by framework |
| **UI end-to-end tests** — Playwright (the analogy) | What the **app** renders and how it behaves | Deterministic assertions | Yes | Yes | n/a — checks the app, not the agent |

## The one-line difference

```text
Playwright tests what your app renders.
AgentWright tests what your agent did.
```

Observability shows you the trace. Evals grade the output. Guardrails filter the call boundary. AgentWright is none of those: it reads the trace the way a test runner reads application behavior and returns a verdict a machine can act on — before commit, on the process, not the prose.

## When each category is the right tool

- **You want to see and explore what happened** → use an observability platform. Genuinely. AgentWright is not a dashboard and does not replace one.
- **You want to compare model versions on output quality** → use an eval framework. AgentWright does not score output quality.
- **You want to validate a single call's input/output shape** → use guardrails. AgentWright does not sit at the call boundary.
- **You want a machine-checkable verdict on whether the agent's *process* held up — before the commit lands** → that is the gap AgentWright fills.

## What "deterministic gate" buys you — and what it cannot do

- Same trace, same verdict, forever. Verdicts are reproducible, diffable, and safe to put in CI as an exit code.
- No model in the deciding path means no prompt-injection surface in the judge and no score drift.
- The honest cost: structural checking has a provable floor. For any finite rule set there exist self-reports that satisfy the rules without the underlying facts holding. AgentWright does not claim to close that gap — it declares the bound explicitly and ships it in a manifest (see ["This is NOT"](../README.md#this-is-not) in the README).

# Initial Issue Backlog

## M0 Repository Setup

1. Create TypeScript pnpm workspace
2. Add CI workflow
3. Add PR template and issue templates

## M1 Protocol Foundation

4. Implement AgentEvent schema
5. Implement immutable EventStore
6. Implement AgentDOM projection

## M2 Runtime Surface

7. Implement AgentContext and AgentRun
8. Implement BehaviorLocator

## M3 Actions and Expectations

9. Implement auto-retrying expectations
10. Implement controller command queue
11. Implement approve, block, and commit actions
12. Implement actability checks

## M4 Mock Adapter and Trace

13. Implement MockResearcherAdapter
14. Implement Trace JSON recorder
15. Add researcher-basic demo

## Deferred v0.0.2

16. Static replay from trace
17. Deterministic codegen from trace
18. CLI polish

## v0.0.4 Agent-Internal Contract Gates

19. Add `AgentContract` schema and `contract.*` events
20. Project contracts, checkpoints, gates, and contract violations into AgentDOM
21. Add contract locators and expectations
22. Wire contract status into `toBeCommitable` and `commit()`
23. Add static replay coverage for contract status
24. Generate `v004-contract-gates` demo with one passing run and one blocked run


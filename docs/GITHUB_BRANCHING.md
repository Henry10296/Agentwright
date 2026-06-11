# GitHub and Branch Management

## Defaults

- Default branch: `main`
- Package manager: `pnpm`
- Merge policy: squash merge
- Branch style: short-lived feature branches from `main`

## Branch Names

```plain text
setup/repo-foundation
core/event-store
core/agent-dom-projection
core/behavior-locator
core/expect-matchers
core/command-queue-actions
adapter/mock-researcher
trace/json-recorder
demo/researcher-basic
docs/protocol-semantics
```

## Main Protection

Protect `main` with:

- Require pull request before merging.
- Require status checks to pass.
- Require branches to be up to date before merging.
- Require linear history.
- Disallow force pushes.
- Disallow deletion.
- Require conversation resolution.

## Commit and PR Title Format

```plain text
[area] short imperative summary
```

Examples:

```plain text
[core] add immutable event store
[locator] implement strict single-node resolution
[actions] route approvals through command queue
[trace] write JSON run traces
```


# AgentWright In CI

Purpose: run the AgentWright behavior gate in any CI that can execute a shell command. The gate is deterministic (no model calls), prints machine-readable JSON, and reports through exit codes.

## 30-Second Version

```bash
aw test .agentwright/traces --reporter json
```

- Exit `0`: all traces passed. CI goes green.
- Exit `2`: at least one trace has behavior blockers. CI goes red.
- Exit `1`: usage, command, config, or trace-loading failure. CI goes red (misconfiguration, not blockers).

With `--reporter json` (or `--json`), stdout is the full TestRunResult JSON, and the same object is written to `test-results/agentwright/results.json`. Parse either one for verdicts and blocker lists.

## Exit Codes

| Code | Meaning | CI effect |
| --- | --- | --- |
| 0 | passed or completed | green |
| 2 | behavior blockers found | fail the build |
| 1 | usage, command, config, or trace-loading failure | fail the build |

`aw check <gate> <trace.json>` uses the same codes: `0` passed, `2` failed, `1` usage or load error.

## Pre-Commit Gate

`aw hook install` writes a managed block into `.git/hooks/pre-commit`. The block runs `aw test` before every commit when `.agentwright/traces` exists and is non-empty; a failing gate (exit 2) blocks the commit. An empty trace directory lets the commit through.

Three states:

- No existing hook: writes `#!/bin/sh` plus the managed block.
- Existing hook with agentwright markers: replaces the managed block, keeps the rest of your content.
- Existing hook without markers: refuses to overwrite and prints the block so you can wire it in manually.

`aw hook uninstall` removes only the managed block and preserves your own content. If nothing is left, it deletes the now-empty hook file.

Manual block (what `aw hook install` writes):

```sh
# >>> agentwright-gate >>>
# Managed by `aw hook install` / removed by `aw hook uninstall`.
# Blocks the commit when agent trace gates fail (exit codes: 0 pass / 2 fail / 1 load error).
if [ -d ".agentwright/traces" ] && [ -n "$(ls -A .agentwright/traces 2>/dev/null)" ]; then
  echo "agentwright: testing agent traces (.agentwright/traces) before commit..."
  aw test || exit $?
fi
# <<< agentwright-gate <<<
```

Windows: pre-commit hooks run under the `sh` that ships with Git for Windows. `aw` resolves through the npm global bin directory on `PATH`. If the hook cannot find `aw`, replace `aw test` with the absolute path to the `aw` shim (for example `C:\Users\me\AppData\Roaming\npm\aw`).

## GitHub Actions

Option A - the composite action shipped in this repo (`action.yml`):

```yaml
jobs:
  agentwright-gate:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: Henry10296/Agentwright@v0.1.0
        with:
          trace-path: .agentwright/traces
          # contract: agentwright.contract.json
          # install-command: npm install -g ./agentwright-cli-0.1.0.tgz
```

Behavior:

- Gate exit `2` fails the job (the action reads the gate step's outcome and exits non-zero on failure).
- Step outputs: `verdict` (`passed` / `failed`) and `blockers` (number of traces with blockers).
- A per-trace results table is appended to the job summary via `GITHUB_STEP_SUMMARY`, read with `node -e` (no `jq` on Windows runners).

Option B - plain shell steps, no action dependency:

```yaml
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: npm install -g agentwright-cli@latest
      - run: aw test .agentwright/traces --reporter json
      - uses: actions/upload-artifact@v4
        if: always()
        with:
          name: agentwright-results
          path: test-results/agentwright/results.json
```

A `run:` step fails the job on any non-zero exit, which is the whole gate contract. The artifact upload is optional; it publishes `results.json` for failed and passed runs.

## Jenkins

Declarative pipeline stage:

```groovy
stage('AgentWright gate') {
  steps {
    sh 'aw test .agentwright/traces --reporter json'
  }
  post {
    failure {
      echo 'AgentWright gate failed: behavior blockers found (exit 2) or a load/usage error (exit 1).'
    }
  }
}
```

A non-zero exit fails the stage; the `post { failure }` block annotates the run. Parse `test-results/agentwright/results.json` in a later stage for per-trace blockers.

## GitLab CI

`.gitlab-ci.yml` job:

```yaml
agentwright-gate:
  stage: test
  script:
    - npm install -g agentwright-cli@latest
    - aw test .agentwright/traces --reporter json
  artifacts:
    when: always
    paths:
      - test-results/agentwright/results.json
```

A non-zero script exit fails the job. `when: always` uploads `results.json` on pass and fail.

## Caveats

- `kappaTier` is not a CLI flag. It is a field in the contract config JSON; set it there and pass the file with `--contract`.
- `agentwright-cli` is not published to npm yet (the bare name `agentwright` is held by an unrelated placeholder package), so the default install command (`npm install -g agentwright-cli@latest`) fails until the first publish. Override it with a tarball URL, `npm install -g .` against a checkout, or an internal registry mirror.
- Codex-imported traces carry no `validation_failure` / `contract_violation` anchor events (the codex converter does not emit them), so κ mid reflection candidates trigger less often than on Claude Code traces; `tool_failure` anchors, loose-tier vocabulary hits, and reference resolution still produce annotations. Checkpoint evidence always comes from the deterministic wire rules over message, tool, and test events (for example the verify rule `acceptSessionAnyTest`).
- Trace semantics differ by surface when no traces exist: the pre-commit gate passes an empty trace directory (nothing to test), while a CI gate step fails on the "no trace files found" load error. Pick the surface that matches your intent.
- Never upload `raw/` layers as CI artifacts. `aw import` writes `raw/session.jsonl`, a byte-identical copy of the source session, under `.agentwright/traces/<session>/raw/`; it is gitignored for the same privacy reason. Upload `trace.json`, `results.json`, and reports only.
- `aw check <gate> <trace.json> --json` works in any argument order; only `--reporter` takes a value token.

# Branch Protection Checklist

Apply to `main`.

Required settings:

- Require a pull request before merging.
- Require status checks to pass before merging.
- Require branches to be up to date before merging.
- Require conversation resolution before merging.
- Require linear history.
- Block force pushes.
- Block branch deletion.

Required status check:

```plain text
CI / build-test
```

Recommended after collaborators join:

- Require one approval.
- Require CODEOWNERS review for protocol files.
- Dismiss stale approvals when new commits are pushed.

Merge options:

- Enable squash merge.
- Disable merge commits.
- Disable rebase merge unless the team strongly prefers it.


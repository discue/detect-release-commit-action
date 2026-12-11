# Detect Release Commit Action

A lightweight Node 24 GitHub Action that detects `release-please` release commits (such as `chore(main): release 1.2.3` or `chore: release 1.2.3`) and outputs whether workflow execution should be skipped.

## How it works

The action inspects the commit message in the following order:

1. Explicit `commit-message` input (if provided)
2. `head_commit.message` from the GitHub event payload (available on `push` events without needing `actions/checkout`)
3. `git log -1 --pretty=%B` from the checked-out repository (used on `pull_request`, `workflow_dispatch`, etc. when `actions/checkout` has run)

It extracts the commit subject (first line) and tests it against the configured `pattern` (default: `^chore(\([^)]+\))?: release\s`).

If the commit is a merge commit (`Merge pull request #<n> ...` or `Merge branch ...`) and its subject does not match directly (unless `commit-message` was explicitly provided), the action also checks:

- The pushed `commits` list in the GitHub `push` event payload (matching if any commit in the merge matches `pattern`)
- The remaining non-empty lines of the merge commit message body (for example, the PR title line included by GitHub merge commits, or when using the local git fallback)

Both `release-detected` and `skip` outputs are set to `"true"` or `"false"`.

## Inputs

| Input | Description | Required | Default |
| --- | --- | --- | --- |
| `pattern` | Regular expression matched against the commit subject line | No | `^chore(\([^)]+\))?: release\s` |
| `commit-message` | Explicit commit message to evaluate instead of reading from payload/git | No | `""` |

## Outputs

| Output | Description |
| --- | --- |
| `release-detected` | `"true"` if the commit matches the release pattern, otherwise `"false"` |
| `skip` | Alias of `release-detected` (`"true"` or `"false"`) |

## Usage

### Skip remaining steps in a single job

On `push` events, `actions/checkout` is not even required before running the check:

```yaml
on:
  push:
    branches:
      - main

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - name: Detect release commit
        id: release-check
        uses: discue/skip-if-release-commit-action@v1

      - name: Checkout
        if: steps.release-check.outputs.skip != 'true'
        uses: actions/checkout@v4

      - name: Build and deploy
        if: steps.release-check.outputs.skip != 'true'
        run: npm ci && npm run deploy
```

### Skip downstream jobs in a workflow

Use a lightweight check job to gate expensive downstream jobs:

```yaml
on:
  push:
    branches:
      - main

jobs:
  check:
    runs-on: ubuntu-latest
    outputs:
      skip: ${{ steps.release-check.outputs.skip }}
    steps:
      - name: Detect release commit
        id: release-check
        uses: discue/skip-if-release-commit-action@v1

  test:
    needs: check
    if: needs.check.outputs.skip != 'true'
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npm test
```

## Development

```bash
npm install
npm run build   # bundles src/index.js into dist/index.js
npm run check   # runs eslint and node --test
```

[![ToolShield Score](https://app.toolshield-audit.workers.dev/badge/repo/lazarus426666/actions-audit.svg)](https://app.toolshield-audit.workers.dev/audit/lazarus426666/actions-audit)

# actions-audit

Lightweight GitHub Actions workflow scanner for CI/CD supply-chain and hardening review.

## Quickstart

```bash
npm test
node ./bin/actions-audit.mjs .github/workflows --format text
```

## GitHub Action

```yaml
name: workflow-audit
on:
  pull_request:
  push:
    branches: [main]
permissions:
  contents: read
jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@8f4b7f84864484a7bf31766abe9204da3cbe65b3
      - uses: ./.github/actions/actions-audit
```

## SARIF upload

```yaml
- name: Run audit
  run: node ./bin/actions-audit.mjs .github/workflows --format sarif > results.sarif
- name: Upload SARIF
  uses: github/codeql-action/upload-sarif@v3
  with:
    sarif_file: results.sarif
```

## Rule coverage

| ID | Severity | Title |
|---|---:|---|
| GHA-001 | high | Unpinned third-party action ref |
| GHA-002 | high | Workflow triggered by pull_request_target |
| GHA-003 | medium | Top-level permissions not declared |
| GHA-004 | high | Dangerous write permissions granted |
| GHA-005 | critical | Inline script uses untrusted GitHub context |
| GHA-006 | medium | curl pipe to shell detected |
| GHA-007 | high | Self-hosted runner used |
| GHA-008 | medium | Secrets exposed to pull request context |
| GHA-009 | low | Workflow missing concurrency control |
| GHA-010 | medium | Workflow dispatch input lacks validation hint |
| GHA-011 | critical | Potential plaintext credential material found |
| GHA-012 | medium | Action downloads code without checksum verification |
| GHA-013 | medium | Workflow missing timeout-minutes |
| GHA-014 | medium | Mutable container or action version used |
| GHA-015 | high | Workflow writes to $GITHUB_ENV from untrusted data |
| GHA-016 | medium | Workflow command injection primitive detected |
| GHA-017 | high | Insecure checkout or repository path handling |
| GHA-018 | medium | Overbroad token or secret inheritance |
| GHA-019 | low | Missing explicit shell specification |
| GHA-020 | high | Artifact or cache poisoning risk |
| GHA-021 | medium | Untrusted matrix or workflow expression usage |
| GHA-022 | critical | Potential secret exfiltration to logs or external network |

## Live web scanner

Try the hosted scanner at https://app.toolshield-audit.workers.dev for a browser-based workflow review.

Need help remediating findings? Deep AI Remediation is $19, or get the Team 5-Pack for $49.


## Live web scanner

https://app.toolshield-audit.workers.dev/actions

## Remote MCP client setup

```json
{
  "mcpServers": {
    "actions-audit": {
      "url": "https://app.toolshield-audit.workers.dev/mcp/actions"
    }
  }
}
```

[![ToolShield Score](https://app.toolshield-audit.workers.dev/badge/repo/lazarus426666/actions-audit.svg)](https://app.toolshield-audit.workers.dev/audit/lazarus426666/actions-audit)

# actions-audit

Lightweight GitHub Actions workflow scanner for CI/CD supply-chain and hardening review.

Live Web Scanner, Security Directory & Pro CI/CD API:

[Compare all four tools](https://lazarus426666.github.io/)

https://app.toolshield-audit.workers.dev/actions
https://app.toolshield-audit.workers.dev/directory
https://app.toolshield-audit.workers.dev/#pro

## Quickstart

```bash
npx github:lazarus426666/actions-audit
npx github:lazarus426666/actions-audit .github/workflows --format text
npx github:lazarus426666/actions-audit --mcp
```

Remote MCP URL:

```text
https://app.toolshield-audit.workers.dev/mcp/actions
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

#!/usr/bin/env node
import { promises as fs } from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { scanWorkflowContent, scanWorkflowFiles, formatText, formatMarkdown, formatSarif, shouldFail } from '../src/actions_engine.js';

const VERSION = '1.1.2';

function parseArgs(argv) {
  const opts = { format: 'text', failOn: undefined, failOnPassed: false, quiet: false, mcp: false, paths: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--format') opts.format = argv[++i] || 'text';
    else if (a === '--fail-on') { opts.failOnPassed = true; opts.failOn = argv[++i] || 'high'; }
    else if (a === '--quiet') opts.quiet = true;
    else if (a === '--mcp') opts.mcp = true;
    else if (a === '--version') opts.version = true;
    else if (a === '--help' || a === '-h') opts.help = true;
    else opts.paths.push(a);
  }
  return opts;
}

async function expandTargets(inputs) {
  if (!inputs.length) return ['.github/workflows'];
  const out = [];
  for (const p of inputs) {
    const st = await fs.stat(p);
    if (st.isDirectory()) {
      const entries = await fs.readdir(p);
      for (const e of entries) out.push(path.join(p, e));
    } else {
      out.push(p);
    }
  }
  return out;
}

function render(result, format) {
  if (format === 'json') return JSON.stringify(result, null, 2);
  if (format === 'sarif') return JSON.stringify(JSON.parse(formatSarif(result)), null, 2);
  if (format === 'markdown') return formatMarkdown(result);
  return formatText(result);
}

const TOOL_DEF = {
  name: 'audit_github_actions',
  title: 'Audit GitHub Actions workflow',
  description: 'Scan a GitHub Actions workflow YAML for supply-chain and security issues.',
  inputSchema: {
    type: 'object',
    properties: {
      content: {
        type: 'string',
        description: 'Full text content of the GitHub Actions workflow YAML file to audit.'
      },
      filename: {
        type: 'string',
        description: 'Optional filename for reporting context, for example .github/workflows/ci.yml.'
      }
    },
    required: ['content'],
    additionalProperties: false
  },
  annotations: {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false
  }
};

function mcpResult(id, result) {
  return JSON.stringify({ jsonrpc: '2.0', id, result });
}

function mcpError(id, code, message) {
  return JSON.stringify({ jsonrpc: '2.0', id, error: { code, message } });
}

function findingsText(report) {
  const { summary, findings } = report;
  const lines = [
    `Grade: ${summary.grade}`,
    `Score: ${summary.score}`,
    `Findings: ${summary.findingCount}`,
    `Max severity: ${summary.maxSeverity}`
  ];
  if (findings.length === 0) {
    lines.push('No findings — workflow looks clean.');
  } else {
    for (const finding of findings) {
      lines.push(`[${finding.severity.toUpperCase()}] ${finding.ruleId} ${finding.filename}:${finding.line} — ${finding.message}`);
      if (finding.recommendation) lines.push(`Remediation: ${finding.recommendation}`);
    }
  }
  return lines.join('\n');
}

async function handleMcpMessage(raw) {
  let message;
  try {
    message = JSON.parse(raw);
  } catch {
    return null;
  }

  const { id, method, params } = message;

  if (method === 'notifications/initialized') return null;

  if (method === 'initialize') {
    return mcpResult(id, {
      protocolVersion: (params && params.protocolVersion) || '2024-11-05',
      serverInfo: { name: 'actions-audit', version: VERSION },
      capabilities: { tools: { listChanged: false } }
    });
  }

  if (method === 'ping') return mcpResult(id, {});
  if (method === 'tools/list') return mcpResult(id, { tools: [TOOL_DEF] });

  if (method === 'tools/call') {
    const toolName = params && params.name;
    const args = (params && params.arguments) || {};
    if (toolName !== 'audit_github_actions') {
      return mcpError(id, -32602, `Unknown tool: ${toolName}`);
    }
    if (typeof args.content !== 'string') {
      return mcpError(id, -32602, 'Missing required argument: content (string)');
    }
    try {
      const report = await scanWorkflowContent(args.content, args.filename || 'workflow.yml');
      return mcpResult(id, {
        content: [{ type: 'text', text: findingsText(report) }],
        structuredContent: report,
        isError: false
      });
    } catch (error) {
      return mcpError(id, -32603, `Scan error: ${error.message}`);
    }
  }

  return mcpError(id, -32601, `Method not found: ${method}`);
}

async function runMcp() {
  const rl = readline.createInterface({ input: process.stdin, terminal: false });
  for await (const line of rl) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const response = await handleMcpMessage(trimmed);
    if (response !== null) process.stdout.write(`${response}\n`);
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));

  if (opts.mcp) {
    await runMcp();
    return 0;
  }

  if (opts.version) {
    console.log(VERSION);
    return 0;
  }

  if (opts.help) {
    console.log(
      'Usage: actions-audit [paths...] [--format text|json|sarif|markdown] [--fail-on low|medium|high|critical] [--quiet]\n' +
      '       npx -y actions-audit\n' +
      '       npx -y actions-audit --mcp\n' +
      '       actions-audit --version\n'
    );
    return 0;
  }

  const targets = await expandTargets(opts.paths);
  const fileObjects = await Promise.all(targets.map(async (p) => ({ content: await fs.readFile(p, 'utf8'), filename: p })));
  const result = await scanWorkflowFiles(fileObjects);
  const output = render(result, opts.format);

  if (!opts.quiet) {
    if (opts.format === 'json' || opts.format === 'sarif') process.stdout.write(`${output}\n`);
    else console.log(output);
  }

  if (!opts.quiet && opts.format === 'text') {
    const sev = result.summary.maxSeverity;
    if (sev === 'high' || sev === 'critical') {
      process.stderr.write('\nTip: high/critical findings detected. Review AI-assisted remediation at https://app.toolshield-audit.workers.dev/actions\n');
      process.stderr.write('Free scanner (no signup): https://app.toolshield-audit.workers.dev/#free-scan — Pro deep audit / CI packs: https://app.toolshield-audit.workers.dev/#pro\n');
    }
  }

  return opts.failOnPassed && shouldFail(result, opts.failOn) ? 1 : 0;
}

main().then((code) => process.exit(code)).catch((err) => {
  console.error(err.stack || String(err));
  process.exit(2);
});

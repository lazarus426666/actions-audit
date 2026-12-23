#!/usr/bin/env node
import { promises as fs, readFileSync } from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { scanWorkflowContent, scanWorkflowFiles, formatText, formatMarkdown, formatSarif, shouldFail } from '../src/actions_engine.js';

const VERSION = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;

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

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log('Usage: actions-audit [paths...] [--format text|markdown|sarif] [--fail-on level] [--quiet] [--mcp] [--version]');
    process.exit(0);
  }
  if (opts.version) {
    console.log(VERSION);
    process.exit(0);
  }

  if (opts.mcp) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: false });
    rl.on('line', line => {
      try {
        const msg = JSON.parse(line);
        if (msg.method === 'ping') console.log(JSON.stringify({ ok: true, version: VERSION }));
      } catch {
        console.log(JSON.stringify({ ok: false, error: 'invalid-json' }));
      }
    });
    return;
  }

  const targets = await expandTargets(opts.paths);
  const result = await scanWorkflowFiles(targets);
  const findings = result.findings ?? result;
  const summary = result.summary ?? findings.reduce((acc, f) => { acc[f.severity] = (acc[f.severity] || 0) + 1; return acc; }, {});
  const out = opts.format === 'markdown' ? formatMarkdown(result) : opts.format === 'sarif' ? formatSarif(result) : formatText(result);
  if (!opts.quiet) console.log(out);
  const exitCode = shouldFail(findings, opts.failOnPassed ? opts.failOn : 'high') ? 1 : 0;
  process.exit(exitCode);
}

main().catch(err => { console.error(err); process.exit(1); });
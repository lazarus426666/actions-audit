#!/usr/bin/env node
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { scanWorkflowFiles, formatText, formatMarkdown, formatSarif, shouldFail } from '../src/actions_engine.js';

const VERSION = '1.0.0';

function parseArgs(argv) {
  const opts = { format: 'text', failOn: undefined, failOnPassed: false, quiet: false, paths: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--format') opts.format = argv[++i] || 'text';
    else if (a === '--fail-on') { opts.failOnPassed = true; opts.failOn = argv[++i] || 'high'; }
    else if (a === '--quiet') opts.quiet = true;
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
    } else out.push(p);
  }
  return out;
}

function render(result, format) {
  if (format === 'json') return JSON.stringify(result, null, 2);
  if (format === 'sarif') return JSON.stringify(formatSarif(result), null, 2);
  if (format === 'markdown') return formatMarkdown(result);
  return formatText(result);
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.version) { console.log(VERSION); return 0; }
  if (opts.help) {
    console.log(`Usage: actions-audit [paths...] [--format text|json|sarif|markdown] [--fail-on low|medium|high|critical] [--quiet]`);
    return 0;
  }
  const targets = await expandTargets(opts.paths);
  const result = await scanWorkflowFiles(targets);
  const output = render(result, opts.format);
  if (!opts.quiet) console.log(output);
  return opts.failOnPassed && shouldFail(result, opts.failOn) ? 1 : 0;
}

main().then(code => process.exit(code)).catch(err => { console.error(err.stack || String(err)); process.exit(2); });

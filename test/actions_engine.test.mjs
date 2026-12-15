import test from 'node:test';
import assert from 'node:assert/strict';
import { RULES, scanWorkflowContent, scanWorkflowFiles, formatSarif, formatMarkdown, formatText, shouldFail } from '../src/actions_engine.js';
import { promises as fs, writeFileSync, rmSync } from 'node:fs';
import { execFile, spawnSync } from 'node:child_process';
import { promisify } from 'node:util';
const exec = promisify(execFile);
const bad = 'on: pull_request_target:\n';

test('rules count', () => assert.equal(RULES.length, 22));
test('rule ids cover 001..022', () => { const ids = new Set(RULES.map(r => r.id)); for (let i=1;i<=22;i++) assert.ok(ids.has(`GHA-${String(i).padStart(3,'0')}`)); });
test('scan returns object shape', async () => { const r = await scanWorkflowContent('permissions:\n  contents: read\nconcurrency: c\n'); assert.ok('files' in r && 'findings' in r && 'summary' in r); });
test('hardened workflow grades A', async () => { const y = 'permissions:\n  contents: read\nconcurrency: c\n'; const r = await scanWorkflowContent(y); assert.equal(r.summary.grade, 'A'); });
test('findings array', async () => { const r = await scanWorkflowContent(bad); assert.ok(Array.isArray(r.findings)); });
test('format text contains findings', async () => { const r = await scanWorkflowContent(bad); assert.match(formatText(r), /GHA-002|GHA-003|GHA-009/); });
test('format markdown has summary', async () => { const r = await scanWorkflowContent(bad); assert.match(formatMarkdown(r), /Score|Grade|Findings/); });
test('format sarif version', async () => { const r = await scanWorkflowContent(bad); assert.match(formatSarif(r), /2\.1\.0/); });
test('shouldFail high', async () => { const r = await scanWorkflowContent(bad); assert.equal(shouldFail(r, 'high'), true); });
test('shouldFail critical only false when no critical', async () => { const r = await scanWorkflowContent(bad); assert.equal(shouldFail(r, 'critical'), false); });
test('scanWorkflowFiles', async () => { const p = '/srv/workspace/actions-audit/tmp-test.yml'; try { await fs.writeFile(p, bad); const r = await scanWorkflowFiles([p]); assert.ok(r.findings.length > 0); } finally { await fs.rm(p, { force: true }); } });
test('cli help', async () => { const { stdout } = await exec('node', ['./bin/actions-audit.mjs', '--help'], { cwd: '/srv/workspace/actions-audit' }); assert.match(stdout, /Usage:/); });
test('cli version', async () => { const { stdout } = await exec('node', ['./bin/actions-audit.mjs', '--version'], { cwd: '/srv/workspace/actions-audit' }); assert.match(stdout.trim(), /^1\.1\.2$/); });
test('cli exits 1 on fail-on low', () => { const p = '/srv/workspace/actions-audit/tmp-test.yml'; try { writeFileSync(p, bad); const r = spawnSync('node', ['./bin/actions-audit.mjs', '--fail-on', 'low', p], { cwd: '/srv/workspace/actions-audit', encoding: 'utf8' }); assert.equal(r.status, 1); } finally { rmSync(p, { force: true }); } });
test('cli json output', async () => { const p = '/srv/workspace/actions-audit/tmp-test.yml'; try { await fs.writeFile(p, bad); const { stdout } = await exec('node', ['./bin/actions-audit.mjs', '--format', 'json', '--fail-on', 'none', p], { cwd: '/srv/workspace/actions-audit' }); assert.match(stdout, /"summary"/); } finally { await fs.rm(p, { force: true }); } });
test('cli markdown output', async () => { const p = '/srv/workspace/actions-audit/tmp-test.yml'; try { await fs.writeFile(p, bad); const { stdout } = await exec('node', ['./bin/actions-audit.mjs', '--format', 'markdown', '--fail-on', 'none', p], { cwd: '/srv/workspace/actions-audit' }); assert.match(stdout, /Score|Grade/); } finally { await fs.rm(p, { force: true }); } });
test('scan score numeric', async () => { const r = await scanWorkflowContent('permissions:\n  contents: read\n'); assert.equal(typeof r.summary.score, 'number'); });
test('summary text exists', async () => { const r = await scanWorkflowContent('permissions:\n  contents: read\n'); assert.equal(typeof r.summary.grade, 'string'); });
test('sarif has runs', async () => { const r = await scanWorkflowContent(bad); assert.ok(JSON.parse(formatSarif(r)).runs); });
test('text formatter includes grade', async () => { const r = await scanWorkflowContent('permissions:\n  contents: read\n'); assert.match(formatText(r), /Grade/); });

test('--mcp stdio initialize/tools/list/tools/call', async () => {
  const child = spawnSync('node', ['./bin/actions-audit.mjs', '--mcp'], {
    cwd: '/srv/workspace/actions-audit',
    input: [
      JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'test', version: '1.0.0' } } }),
      JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }),
      JSON.stringify({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'audit_github_actions', arguments: { content: 'permissions:\n  contents: read\n' } } })
    ].join('\n') + '\n',
    encoding: 'utf8'
  });
  assert.equal(child.status, 0);
  assert.match(child.stdout, /audit_github_actions/);
});

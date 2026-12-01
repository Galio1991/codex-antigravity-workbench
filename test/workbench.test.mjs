import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile, writeFile } from 'node:fs/promises';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { root, registry, projectById, preparePacket, loadPacket, packetFile, codexArgs, reviewPacket } from '../scripts/workbench-core.mjs';
import path from 'node:path';

test('project scope rejects unknown IDs and broad unregistered roots', async () => {
  assert.equal((await projectById('demo')).id, 'demo');
  await assert.rejects(projectById('../pilot'), /not registered/);
  await assert.rejects(projectById('D:/'), /not registered/);
  const projects = await registry();
  assert.equal(new Set(projects.map(project => project.id)).size, projects.length);
});

test('packets are central, explicit, project-bound and reject altered evidence', async () => {
  const input = { goal: 'Validate percentage discount boundaries',
    acceptance: ['10 percent of 100 leaves 90'], files: ['src/pricing.js', 'test/pricing.test.mjs'] };
  const prepared = await preparePacket('demo', input);
  assert.ok(prepared.packetFile.startsWith(root));
  const packet = await loadPacket('demo');
  const original = await readFile(packetFile('demo'), 'utf8');
  try {
    packet.files[0].content = 'fabricated';
    await writeFile(packetFile('demo'), JSON.stringify(packet));
    await assert.rejects(loadPacket('demo'), /altered/);
    packet.projectId = 'workbench';
    await writeFile(packetFile('demo'), JSON.stringify(packet));
    await assert.rejects(loadPacket('demo'), /Invalid/);
  } finally { await writeFile(packetFile('demo'), original); }
  await assert.rejects(preparePacket('demo', { ...input, files: ['../AGENTS.md'] }));
  await assert.rejects(preparePacket('demo', { ...input, files: ['.env'] }));
  for (const file of ['.local/installation/manifest.json', '.LOCAL/installation/manifest.json', '.local./installation/manifest.json']) {
    await assert.rejects(preparePacket('workbench', { ...input, files: [file] }), /Excluded source path/);
  }
});

test('Codex peer invocation suppresses persistence, command tools and recursive configuration', () => {
  const args = codexArgs('answer.txt');
  assert.ok(args.includes('--ignore-user-config'));
  assert.ok(args.includes('--ephemeral'));
  assert.ok(args.includes('read-only'));
  assert.ok(args.includes('shell_tool'));
  assert.ok(args.includes('multi_agent'));
  assert.ok(args.includes('project_doc_max_bytes=0'));
  assert.ok(!args.some(arg => arg.includes('dangerously')));
});

test('mock review retains project fingerprint and saves an explicitly marked test receipt', async () => {
  const result = await reviewPacket({ projectId: 'demo', timeoutSeconds: 20 }, async input => {
    assert.equal(input.reviewer, 'antigravity');
    assert.match(input.prompt, /BEGIN EVIDENCE/);
    return { ok: true, status: 'MOCK', response: 'Offline protocol test; no model called' };
  });
  assert.ok(result.selectedSourcesUnchanged);
  assert.equal(JSON.parse(await readFile(result.receiptFile)).status, 'MOCK');
});

test('enriched packets retain task/check evidence and reject a changed Git baseline before review', async () => {
  const prepared = await preparePacket('demo', { goal: 'Inspect selected source changes', taskId: 'discount-boundaries',
    acceptance: ['Ten percent of 100 leaves 90'], files: ['src/pricing.js'], includeDiff: true,
    verification: { command: 'node --test test/pricing.test.mjs', status: 'not_run', summary: 'Protocol test only' } });
  assert.equal(prepared.changesIncluded, true);
  assert.equal(prepared.verificationStatus, 'not_run');
  const packet = await loadPacket('demo');
  assert.equal(packet.verification.reportedBy, 'caller');
  assert.deepEqual(packet.changes.filesWithoutIndexEntry, []);
  const original = await readFile(packetFile('demo'), 'utf8');
  try {
    packet.changes.baseCommit = '0'.repeat(40);
    await writeFile(packetFile('demo'), JSON.stringify(packet));
    await assert.rejects(reviewPacket({ projectId: 'demo' }, () => assert.fail('Model must not be called')), /Git evidence/);
  } finally { await writeFile(packetFile('demo'), original); }
  const result = await reviewPacket({ projectId: 'demo' }, async input => {
    assert.match(input.prompt, /caller-reported/);
    assert.match(input.prompt, /"status":"not_run"/);
    return { ok: true, status: 'MOCK', response: 'No model or tests were run by this reviewer' };
  });
  assert.equal(result.taskId, 'discount-boundaries');
});

for (const [host, peer] of [['codex', 'antigravity'], ['antigravity', 'codex']]) {
  test(`MCP called by ${host} selects ${peer} and exposes exactly two tools`, async () => {
    const client = new Client({ name: 'global-workbench-acceptance', version: '1.0.0' });
    try {
      await client.connect(new StdioClientTransport({ command: process.execPath,
        args: [path.join(root, 'scripts', 'review-server.mjs')], cwd: root,
        env: { ...process.env, WORKBENCH_CALLER: host } }));
      assert.deepEqual((await client.listTools()).tools.map(tool => tool.name).sort(), ['review_health', 'review_packet']);
      const result = await client.callTool({ name: 'review_health', arguments: {} });
      assert.notEqual(result.isError, true);
      assert.equal(result.structuredContent.defaultReviewer, peer);
      assert.deepEqual(result.structuredContent.packetFeatures, ['selected-git-diff', 'caller-reported-verification', 'task-id']);
      const denied = await client.callTool({ name: 'review_packet', arguments: { project_id: 'unknown' } });
      assert.equal(denied.isError, true);
    } finally { await client.close(); }
  });
}

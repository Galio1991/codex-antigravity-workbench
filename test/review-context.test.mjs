import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdir, mkdtemp, writeFile, rm, readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { root, registry } from '../scripts/workbench-core.mjs';
import { renderProjectIndex } from '../lib/project-index.mjs';
import { selectedChanges, verificationEvidence } from '../lib/review-context.mjs';

async function repository(t) {
  const parent = path.join(root, '.local', 'test-repositories');
  await mkdir(parent, { recursive: true });
  const directory = await mkdtemp(path.join(parent, 'context-'));
  t.after(async () => {
    const resolved = path.resolve(directory);
    assert.ok(resolved.startsWith(path.resolve(parent) + path.sep));
    await rm(resolved, { recursive: true, force: true });
  });
  const git = (...args) => execFileSync('git', ['-c', `safe.directory=${directory.replaceAll('\\', '/')}`,
    '-c', `core.hooksPath=${path.join(directory, 'no-hooks')}`, '-c', 'core.fsmonitor=false',
    '-c', 'user.name=Workbench Test', '-c', 'user.email=workbench-test@example.invalid',
    '-c', 'commit.gpgSign=false', ...args], { cwd: directory, windowsHide: true, encoding: 'utf8',
    env: Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_/i.test(key))) });
  git('init', '--quiet', '--template=', '-b', 'main');
  return { directory, git };
}

test('generated project index is current and keeps internal links portable', async () => {
  const expected = renderProjectIndex(await registry(), root);
  assert.equal((await readFile(path.join(root, 'projects', 'INDEX.md'), 'utf8')).replaceAll('\r\n', '\n'), expected);
  assert.match(expected, /\]\(\.\.\/README\.md\)/);
  assert.match(expected, /\.\.\/examples\/review-demo\/README\.md/);
  assert.notEqual(renderProjectIndex([{ id: 'x', name: 'Other', path: root, log: 'logs/x.md' }], root), expected);
});

test('verification remains explicit caller evidence and rejects incomplete or invented statuses', () => {
  assert.deepEqual(verificationEvidence(), { status: 'not_provided' });
  const reported = verificationEvidence({ command: 'npm test', status: 'passed', summary: '4 tests passed' });
  assert.equal(reported.reportedBy, 'caller');
  assert.equal(verificationEvidence({ command: 'npm test', status: 'not_run', summary: 'Dependencies unavailable' }).status, 'not_run');
  assert.throws(() => verificationEvidence({ command: 'npm test', status: 'passed' }), /together/);
  assert.throws(() => verificationEvidence({ command: 'npm test', status: 'probably', summary: 'Guess' }), /together/);
});

test('Git evidence includes only selected staged/unstaged changes and identifies new files', async t => {
  const { directory, git } = await repository(t);
  const project = path.join(directory, 'nested project');
  await mkdir(project);
  await writeFile(path.join(project, 'selected.js'), 'export const value = 1;\n');
  await writeFile(path.join(project, 'unrelated.js'), 'PRIVATE_UNRELATED_BEFORE\n');
  git('add', '--', 'nested project/selected.js', 'nested project/unrelated.js');
  git('commit', '--quiet', '-m', 'Fixture baseline');
  await writeFile(path.join(project, 'selected.js'), 'export const value = 2;\n');
  git('add', '--', 'nested project/selected.js');
  await writeFile(path.join(project, 'selected.js'), 'export const value = 3;\n');
  await writeFile(path.join(project, 'unrelated.js'), 'PRIVATE_UNRELATED_AFTER\n');
  await writeFile(path.join(project, 'new.js'), 'export const added = true;\n');
  await writeFile(path.join(project, 'data[1].js'), 'export const literal = true;\n');
  const changes = await selectedChanges(project, ['selected.js', 'new.js']);
  assert.match(changes.patch, /-export const value = 1;/);
  assert.match(changes.patch, /\+export const value = 3;/);
  assert.doesNotMatch(changes.patch, /PRIVATE_UNRELATED|unrelated\.js/);
  assert.deepEqual(changes.filesWithoutIndexEntry, ['new.js']);
  assert.match(changes.baseCommit, /^[a-f0-9]{40,64}$/);
  assert.notDeepEqual(await selectedChanges(project, ['selected.js']), changes);
  assert.deepEqual((await selectedChanges(project, ['data[1].js'])).filesWithoutIndexEntry, ['data[1].js']);
  // A literal glob filename cannot be a Windows source path because it contains a colon.
  await assert.rejects(selectedChanges(project, [':(glob)*.js']), /Excluded source path/);
  await assert.rejects(selectedChanges(project, ['../outside.js']), /Excluded source path/);
});

test('Git evidence changes when HEAD moves even if the selected working file stays identical', async t => {
  const { directory, git } = await repository(t);
  await writeFile(path.join(directory, 'selected.js'), 'export const value = 1;\n');
  git('add', '--', 'selected.js');
  git('commit', '--quiet', '-m', 'Baseline');
  const before = await selectedChanges(directory, ['selected.js']);
  git('commit', '--allow-empty', '--quiet', '-m', 'Different base');
  const after = await selectedChanges(directory, ['selected.js']);
  assert.equal(before.patch, after.patch);
  assert.notEqual(before.baseCommit, after.baseCommit);
});

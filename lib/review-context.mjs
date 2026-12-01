import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { access } from 'node:fs/promises';
import path from 'node:path';
import { sourceFile } from './review-evidence.mjs';

const execute = promisify(execFile);

export function verificationEvidence(value) {
  if (value === undefined) return { status: 'not_provided' };
  if (!value || !['passed', 'failed', 'not_run'].includes(value.status) ||
      typeof value.command !== 'string' || !value.command.trim() || value.command.length > 2000 ||
      typeof value.summary !== 'string' || !value.summary.trim() || value.summary.length > 4000) {
    throw new Error('Provide check command, status (passed/failed/not_run) and summary together');
  }
  return { reportedBy: 'caller', command: value.command, status: value.status, summary: value.summary };
}

export async function selectedChanges(root, files) {
  // Reuse the source guard before giving explicit paths to Git. Never collect a whole-project diff.
  for (const file of files) await sourceFile(root, file);
  let repository = root;
  while (true) {
    try { await access(path.join(repository, '.git')); break; }
    catch {
      const parent = path.dirname(repository);
      if (parent === repository) throw new Error('Selected project is not inside a Git repository');
      repository = parent;
    }
  }
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_/i.test(key)));
  const git = async args => {
    try {
      const { stdout } = await execute('git', ['--no-pager', '-c', 'core.fsmonitor=false',
        '-c', 'core.quotepath=false', '-c', `safe.directory=${repository.replaceAll('\\', '/')}`, ...args],
      { cwd: root, env, windowsHide: true, encoding: 'utf8', timeout: 10000, maxBuffer: 200000 });
      return stdout;
    } catch {
      throw new Error('Cannot collect selected Git changes; use a repository with HEAD or omit --diff');
    }
  };
  const baseCommit = (await git(['rev-parse', '--verify', 'HEAD'])).trim();
  const paths = files.map(file => `:(literal)${file}`);
  const tracked = new Set((await git(['ls-files', '-z', '--', ...paths])).split('\0').filter(Boolean));
  const patch = await git(['diff', '--no-ext-diff', '--no-textconv', '--no-color', '--no-renames',
    '--no-relative', 'HEAD', '--', ...paths]);
  if (Buffer.byteLength(patch) > 60000) throw new Error('Selected diff exceeds 60 KB; narrow the review');
  return { format: 'git-diff-head', baseCommit, patch,
    filesWithoutIndexEntry: files.filter(file => !tracked.has(file)) };
}
